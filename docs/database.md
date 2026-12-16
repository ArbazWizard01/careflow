# CareFlow database design

## Relationships and storage

```mermaid
erDiagram
    User ||--o| PatientProfile : has
    User ||--o| DoctorProfile : has
    User ||--o| AvatarPhoto : has
    User ||--o{ RefreshToken : holds
    User ||--o{ AiDailyUsage : tracks
    User ||--o| AiRequestGate : gates
    User ||--o{ AiConversation : owns
    User ||--o{ AiPendingAction : prepares
    AiConversation ||--o{ AiMessage : contains
    Specialization ||--o{ DoctorProfile : classifies
    DoctorProfile ||--o{ DoctorAvailability : publishes
    DoctorProfile ||--o{ DoctorTimeOff : requests
    DoctorProfile ||--o{ Appointment : attends
    PatientProfile ||--o{ Appointment : books
    Appointment ||--o| Consultation : records
    Consultation ||--o| Prescription : issues
    Prescription ||--o{ PrescriptionItem : contains
    AiGlobalUsage {
      date usageDate PK
      int messages
      int providerCalls
    }
```

Application-generated UUIDs use `CHAR(36)`. Tables use InnoDB with `utf8mb4_unicode_ci`. Fees use `DECIMAL(10,2)` and long clinical fields use `TEXT`. Email writes use trim and lowercase normalization, with a unique index and a database normalization check. Role and profile agreement is a service-level invariant. Account deactivation revokes the doctor's sessions and hides the public profile while preserving the doctor relationship on existing records. Foreign keys restrict deletion along clinical relationships. Avatar photos, refresh sessions, and user-owned CareAssist records cascade on user deletion. Conversation messages also cascade on conversation deletion. Clinic-wide AI usage is keyed independently by date.

The doctor's schedule and patient's history use compound indexes beginning with their profile IDs, followed by `startAt`. Appointments also have `(status, startAt)` and a standalone `startAt` for clinic-wide filtering. Doctor leave uses `(doctorId, startAt)`. Weekly availability uses a unique doctor, weekday, and minute-range key. Foreign-key columns already covered by a leading index or unique constraint use that index.

## Scheduling and appointment lifecycle

Weekdays use ISO numbering, Monday **1** through Sunday **7**. Recurring local working hours use integer minutes from midnight. `endTime` can be 1440 and must exceed `startTime`. Split overnight availability at midnight. Use half-open intervals so adjacent periods can meet at a boundary. Require the same doctor lock for weekly schedule changes and reject overlapping active periods in the application. The migration validates weekday bounds, availability bounds, fee and duration bounds, and chronological appointment and time-off intervals.

Store instant fields as UTC `DATETIME(3)` and date-only values as MySQL `DATE`. Use UTC for database session defaults and the driver. The slot generator translates requested local slots through the configured IANA clinic timezone (`Asia/Kolkata` by default), omitting ambiguous and nonexistent local times at daylight saving boundaries.

Only pending and confirmed bookings reserve time. Authorized cancellation can end either status while the visit has no consultation. A confirmed appointment can enter consultation or become a no-show under the timing rules. The consultation row records that the visit has started. The appointment remains confirmed until completion. See the [appointment lifecycle](../README.md#appointment-lifecycle) for role and timing restrictions.

## Booking concurrency

Appointment writes and schedule changes use the same locking protocol. Every mutation that changes a doctor's available time must acquire an exclusive row lock on that doctor's profile inside a Prisma interactive transaction with isolation level `ReadCommitted`. Use the transaction client and Prisma's tagged-template parameter binding for the primary-key lookup:

```ts
const doctor = await tx.$queryRaw<Array<{ id: string }>>`
  SELECT id FROM DoctorProfile WHERE id = ${doctorId} FOR UPDATE
`;
```

After locking, validate doctor availability, the requested interval, the recurring working window, and time off. Booking and rescheduling then lock the patient profile to serialize the patient's requests across doctors. Check for overlapping pending or confirmed intervals using `existing.startAt < requested.endAt` and `existing.endAt > requested.startAt` for both participants. Return HTTP 409 for conflicts. Insert or update in the same transaction. Under InnoDB and READ COMMITTED, a waiting transaction obtains the lock after the prior commit and reads current bookings. [MySQL transaction isolation](https://dev.mysql.com/doc/refman/8.4/en/innodb-transaction-isolation-levels.html)

Booking, rescheduling, cancellation, confirmation, completion, no-show, schedule edits, and time-off changes all take the doctor lock. When a transaction needs multiple doctor locks, acquire them in ascending ID order. Re-read appointment state after locking and retry only eligible transaction failures known to have rolled back. Rescheduling preserves the original doctor and status and excludes the current appointment from overlap checks. The scheduling service checks upcoming active appointments before changing weekly periods, consultation duration, public availability, or time off in a way that could invalidate them.

The local MySQL integration suites exercise overlapping requests, adjacent slots, rebooking after cancellation, cross-doctor patient conflicts, and schedule edits that would invalidate active appointments.

## Migrations and data access

Prisma 7 resolves the database URL from `apps/api/prisma.config.ts` and generates a CommonJS-compatible TypeScript client under the API's ignored source directory. The Prisma MariaDB driver adapter also supports MySQL and handles runtime connections. Configure timezone as UTC at the database level for server-generated timestamps. [Prisma MySQL connector](https://www.prisma.io/docs/orm/v7/overview/databases/mysql)

Review generated migrations and use custom SQL for checks Prisma cannot express. Apply checked-in migrations with `pnpm db:deploy`. Use `pnpm db:migrate` to author and test schema changes in development. If the development migration role lacks database creation privileges, provision a separate disposable shadow database and set `SHADOW_DATABASE_URL`. Keep migration files immutable after deployment.

Clinical notes and prescriptions derive doctor and patient ownership from the appointment. Public doctor discovery only includes approved profile fields and selected identity fields. Access to patient details, consultations, and prescriptions requires API-side authorization and response projection. Seed fixtures only in a designated development database.

No schema change is needed for draft state. A consultation and optional prescription remain drafts until the assigned doctor completes the confirmed appointment. The completion timestamp and prescription issue time are set in the same transaction. Terminal appointments and their clinical data cannot be edited. The optional development seed fills four reserved fixture IDs and preserves existing data.

## CareAssist storage

Migration `20261213010000_careassist` adds six tables, with no change to appointment, consultation, or prescription records. `AiDailyUsage` uses a composite patient/date primary key. `AiGlobalUsage` tracks clinic-wide counts by date. `AiRequestGate` stores the rolling attempt window and expiring lease. `AiConversation` and `AiMessage` store an owned transcript with unique request IDs per message role. `AiPendingAction` stores immutable appointment preparation details and its terminal execution result.

Quota reservations lock the patient row first, then update the clinic-wide counters with guarded increments. Failed work releases the global message reservation; patient and clinic message usage is committed only with the saved exchange, while request attempts and provider calls remain accounted. Confirmation locks the patient and action before using the existing doctor-row lock. Appointment writes and action results commit together. Expired unconfirmed actions never execute.
