import type { AppointmentStatus } from './types/appointments';

export const CONSULTATION_EARLY_MINUTES = 10;
export const NO_SHOW_GRACE_MINUTES = 15;

export function appointmentWorkflow(
  status: AppointmentStatus,
  startAt: number,
  consultationStarted: boolean,
  now: number,
) {
  const startOpensAt = startAt - CONSULTATION_EARLY_MINUTES * 60_000;
  const noShowOpensAt = startAt + NO_SHOW_GRACE_MINUTES * 60_000;
  const active = status === 'PENDING' || status === 'CONFIRMED';
  const inConsultation = status === 'CONFIRMED' && consultationStarted;
  const awaitingConsultation = status === 'CONFIRMED' && !consultationStarted;
  return {
    active,
    inConsultation,
    startOpensAt,
    noShowOpensAt,
    canStart: awaitingConsultation && now >= startOpensAt,
    canMarkNoShow: awaitingConsultation && now >= noShowOpensAt,
    canComplete: inConsultation && now >= startAt,
    canCancel: active && !consultationStarted,
    canReschedule: active && !consultationStarted && now < startAt,
  };
}
