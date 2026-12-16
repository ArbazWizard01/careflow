# CareFlow Phase 4.6

## Problems identified

- For confirmed appointments, the detail page hid consultation and no-show actions until their time checks passed. Consultation became available at the scheduled start, while no-show waited until the scheduled end. Opening the editor did not persist a start.
- The dashboard had no category for active consultations or past unresolved visits. Its next-patient card could duplicate the upcoming queue, and a saved consultation looked like any other confirmed appointment.
- Patient-visible draft fields and private notes shared a section. The editor provided limited persistent save feedback and navigation warnings. The patient details page lacked a direct route from completion to the summary, history and follow-up booking.

## Lifecycle and timing

| Stage or outcome | Rule                                                                                                                                                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Requested        | A patient books an available slot. An assigned doctor can confirm the request.                                                                                                                                                                    |
| Confirmed        | The clinic visit time is shown. The doctor’s start action opens 10 minutes before the scheduled start.                                                                                                                                            |
| In consultation  | Start creates the existing consultation row. Its creation time records the start. Existing drafts also count as started. The assigned doctor can reopen and edit the draft. Cancellation, rescheduling and no-show are unavailable after start.   |
| Completed        | The scheduled start has arrived, the consultation has started, and symptoms and diagnosis are saved. Completion locks the record and issues any prescription in the same transaction. The patient can then access their summary and prescription. |
| Cancelled        | An eligible open appointment can be cancelled with a reason. Patients can cancel only before the scheduled start.                                                                                                                                 |
| No-show          | The assigned doctor may mark an unstarted confirmed visit as missed at or after 15 minutes past its scheduled start. A doctor can still start a late visit until it is marked missed.                                                             |

Times are compared as instants and displayed in the clinic timezone. Terminal appointments reject further transitions. Existing requested, consultation start, cancellation, completion and no-show timestamps are displayed where applicable. The schema has no dedicated confirmation timestamp, so the Confirmed stage uses a label only.

## Implementation and security

- `packages/shared/src/appointment-workflow.ts` holds the timing policy. The appointment and consultation services apply it inside the existing doctor-lock transaction. The new doctor-only consultation start route verifies ownership and creates one row, so concurrent starts, no-show and completion decisions serialize. Availability and doctor/patient overlap checks use their existing transaction and lock order.
- Appointment responses expose lifecycle timestamps and the existing role-scoped fields. Patients see an active marker while a consultation is underway and can only read finalized clinical data. Private notes stay in the assigned-doctor response. Admin appointment data remains operational. CareAssist proposal preparation now respects the same eligibility as confirmation.
- Appointment details use a compact status header, accessible lifecycle steps, patient avatar and timing, contextual eligibility, and grouped actions. Disabled actions expose persistent explanations and desktop hover/focus tooltips. Local timers update eligibility without a page reload and the API revalidates all writes.
- The editor separates the patient summary from private notes. It provides placeholders, prescription item controls, save feedback, navigation warnings and a confirmation before publishing. Reopening loads the current saved draft. Failed saves preserve in-memory input. Patient completion links use the existing consultation, prescription and history routes. Follow-up booking uses the usual doctor availability and appointment conflict checks.
- Upcoming lists contain future unstarted appointments. The doctor list and dashboard show in-progress consultations and past unresolved visits separately. The past view retains unresolved and terminal visits. Patient and doctor dashboards show in-consultation counts and refresh the time-sensitive lists.

## Verification

- Root lint, typecheck, default tests and production build passed. Default tests passed 26 API and 2 web cases. All 30 MySQL integration tests passed with development watchers stopped and standard deadlines.
- Coverage includes the exact 10-minute start and 15-minute no-show boundaries, doctor ownership, past unresolved and upcoming filters, duplicate starts and completions, reopening saved drafts, and patient visibility after finalization. The prescription issue time matched the completion time.
- Authenticated Chrome used isolated patient and doctor sessions and disposable fictional rows. The doctor used dark mode at 390 CSS pixels and the patient used light mode at 1280 CSS pixels. Both appointment layouts fit their viewports. The browser verified disabled actions and their explanations, automatic unlock without reloading, persisted start, the unsaved-changes prompt, reopening notes and medications, explicit completion, finalized patient summary and prescription, and the existing booking dialog for a follow-up. It also verified the unresolved queue and confirmed no-show. The fixtures were removed.
- At 820 CSS pixels, an authenticated doctor verified keyboard focus and the accessible description on a disabled action, the hover tooltip, the not-allowed cursor, and a layout without horizontal scrolling.
- The final local check returned HTTP 200 for the web and API readiness endpoints, with one listener on each development port. The fixture audit found zero Phase 4.6 users or specializations.

## Deployment notes

- The API response adds display timestamps and the client uses the new consultation start route. Release the API before the corresponding web build. Existing draft records continue to work without a migration.
- Hosted deployment, credentials, proxy behavior and provider checks remain subject to the Phase 4.5 release checklist. No external deployment was made.
- Navigation warnings cover reloads, leaving the document, internal links and cancellable browser history events where supported. Browser support for cancelling same-document history navigation varies.
