# CareFlow screenshot checklist

Capture the running application with fictional fixtures. The existing marketing illustrations are part of the UI. This checklist records the screenshots to capture for the portfolio gallery.

| Capture                | Route or view                         | What to show                                                                             | Suggested filename       |
| ---------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------ |
| Landing page           | /                                     | Hero, role navigation, and a concise view of the public product introduction             | landing.webp             |
| Patient dashboard      | /patient                              | Upcoming or recent appointments and the main patient actions                             | patient-dashboard.webp   |
| Doctor discovery       | /patient/doctors                      | A specialization filter with matching fictional clinicians                               | doctor-discovery.webp    |
| Appointment booking    | Patient doctor detail                 | Open the booking dialog with an available clinic-time slot selected                      | appointment-booking.webp |
| CareAssist             | /patient/care-assist                  | A fictional conversation with doctor or slot cards and a reviewable appointment proposal | care-assist.webp         |
| Doctor dashboard       | /doctor                               | Assigned visits and the clinic-day queue                                                 | doctor-dashboard.webp    |
| Consultation workspace | Doctor appointment detail             | A started fictional consultation with the draft sections visible                         | consultation.webp        |
| Prescriptions          | Patient prescription detail           | A finalized fictional prescription with its demonstration labeling and print action      | prescription.webp        |
| Admin dashboard        | /admin                                | Clinic overview totals and operational appointment activity                              | admin-dashboard.webp     |
| Mobile responsiveness  | Patient dashboard or doctor discovery | The real responsive interface at roughly 390 CSS pixels, including navigation            | mobile.webp              |

Use a dedicated local demo database with the checked-in migrations and fictional seed. Enable the clinical fixtures for completed visits and prescriptions. Use an assigned fictional doctor to start a confirmed visit for the consultation image. For the CareAssist image, use an eligible free-tier model with fictional prompts and inspect the result before capture. Keep unconfirmed actions pending in the booking and CareAssist screenshots.

Use a consistent desktop viewport, such as 1440 × 1000 CSS pixels. Check the mobile capture at its native width. Review screenshots for real names, faces, contact details, browser account chrome, extensions, tokens, or credentials. Export optimized WebP images to a dedicated docs/screenshots directory once approved. Link images only after the files exist and write alt text that identifies the workflow.
