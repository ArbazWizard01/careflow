# CareFlow database design

## Relationships and storage

```mermaid
erDiagram
    User ||--o| PatientProfile : has
    User ||--o| DoctorProfile : has
    User ||--o{ RefreshToken : authenticates
    Specialization ||--o{ DoctorProfile : classifies
    DoctorProfile ||--o{ DoctorAvailability : publishes
    DoctorProfile ||--o{ DoctorTimeOff : requests
    DoctorProfile ||--o{ Appointment : attends
    PatientProfile ||--o{ Appointment : books
    Appointment ||--o| Consultation : records
    Consultation ||--o| Prescription : issues
    Prescription ||--o{ PrescriptionItem : contains
```

Application-generated UUIDs use `CHAR(36)`. Tables use InnoDB with `utf8mb4_unicode_ci`. Fees use `DECIMAL(10,2)`; long clinical fields use `TEXT`. Email writes use trim and lowercase normalization, with a unique index and a database normalization check. Role and profile agreement is a service-level invariant. Account deactivation preserves history. Foreign keys restrict deletion along clinical relationships; only refresh tokens cascade on user deletion.

The doctor's schedule and patient's history use compound indexes beginning with their profile IDs, followed by `startAt`. Appointments also have `(status, startAt)` and a standalone `startAt` for clinic-wide filtering. Doctor leave uses `(doctorId, startAt)`. Weekly availability uses a unique doctor, weekday, and minute-range key. Foreign-key columns already covered by a leading index or unique constraint use that index.

## Scheduling and appointment lifecycle

Weekdays use ISO numbering, Monday **1** through Sunday **7**. Recurring local working hours use integer minutes from midnight. `endTime` can be 1440 and must exceed `startTime`. Split overnight availability at midnight. Use half-open intervals so adjacent periods can meet at a boundary. Require the same doctor lock for weekly schedule changes and reject overlapping active periods in the application. The migration validates weekday bounds, availability bounds, fee and duration bounds, and chronological appointment and time-off intervals.

Store instant fields as UTC `DATETIME(3)` and date-only values as MySQL `DATE`. Use UTC for database session defaults and the driver. Translate requested local slots through the configured IANA clinic timezone (`Asia/Kolkata` by default) before persistence. When adding a booking UI, define how to reject nonexistent local times and disambiguate repeated local times in zones with daylight saving transitions.

Appointments typically move from `PENDING` to `CONFIRMED`, then to `COMPLETED`, `CANCELLED`, or `NO_SHOW` as permitted by the booking service. Only pending and confirmed bookings reserve time. Retain cancellation reasons and timestamps and the completed timestamp when relevant.

## Booking concurrency

Implement appointment writes in the dedicated booking phase. Every mutation that changes a doctor's available time must acquire an exclusive row lock on that doctor's profile inside a Prisma interactive transaction with isolation level `ReadCommitted`. Use the transaction client and Prisma's tagged-template parameter binding for the primary-key lookup:

```ts
const doctor = await tx.$queryRaw<Array<{ id: string }>>`
  SELECT id FROM DoctorProfile WHERE id = ${doctorId} FOR UPDATE
`;
```

After locking, handle a missing doctor and validate account availability, the requested interval, the recurring working window, and time off. Query overlapping appointments for the same doctor with status `PENDING` or `CONFIRMED` and both predicates `existing.startAt < requested.endAt` and `existing.endAt > requested.startAt`. Return HTTP 409 for conflicts. Insert or update in the same transaction and commit. Under InnoDB and READ COMMITTED, a waiting transaction obtains the doctor lock after the prior commit, then reads a fresh snapshot of active bookings. [MySQL transaction isolation](https://dev.mysql.com/doc/refman/8.4/en/innodb-transaction-isolation-levels.html)

Use this protocol for booking, rescheduling, cancellation, reactivation, schedule edits, and time-off changes. Lock multiple doctors in ascending ID order and re-read appointment state after locking. Keep transactions short and use bounded retries for retryable deadlocks where suitable. Direct SQL writes and other writers must honor the same lock. The Phase 1 schema enforces interval validity and exact availability uniqueness. The booking phase supplies the transactional overlap guarantee.

The booking integration suite should use real MySQL and independent HTTP requests. Race two overlapping intervals with distinct start times and assert one success, one HTTP 409, and one active booking. Cover adjacent slots, cancelled slots, different doctors, and a race between booking and a time-off or schedule mutation.

## Migrations and data access

Prisma 7 resolves the database URL from `apps/api/prisma.config.ts` and generates a CommonJS-compatible TypeScript client under the API's ignored source directory. The Prisma MariaDB driver adapter also supports MySQL and handles runtime connections. Configure timezone as UTC at the database level for server-generated timestamps. [Prisma MySQL connector](https://www.prisma.io/docs/orm/v7/overview/databases/mysql)

Review generated migrations and use custom SQL for checks Prisma cannot express. Apply checked-in migrations with `pnpm db:deploy`. Use `pnpm db:migrate` to author and test schema changes in development. If the development migration role lacks database creation privileges, provision a separate disposable shadow database and set `SHADOW_DATABASE_URL`. Keep migration files immutable after deployment.

Clinical notes and prescriptions derive doctor and patient ownership from the appointment. Public doctor discovery only includes approved profile fields and selected identity fields. Access to patient details, consultations, and prescriptions requires API-side authorization and response projection. Seed fixtures only in a designated development database.
