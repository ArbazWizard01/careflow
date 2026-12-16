'use client';

import { createContext, useContext } from 'react';

export const CareAssistWidgetContext = createContext<() => void>(() => {});

export function useCareAssistWidget() {
  return useContext(CareAssistWidgetContext);
}
