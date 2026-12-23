'use client';

import { useEffect, useState } from 'react';
import * as shiftTemplatesApi from '../api/shiftTemplates.api';
import { toShiftTemplateList } from '../types/shiftTemplates.mapper';
import type { ShiftTemplate } from '../types/shiftTemplates.model';

let cache: ShiftTemplate[] | null = null;

/** Every shift template the user can see (all companies they reach), for pickers. */
export function useShiftTemplateOptions() {
  const [shifts, setShifts] = useState<ShiftTemplate[]>(cache ?? []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const all: ShiftTemplate[] = [];
        for (let page = 1; page <= 20; page += 1) {
          const result = toShiftTemplateList(await shiftTemplatesApi.listShiftTemplates({ page, pageSize: 100 }));
          all.push(...result.shifts);
          if (page >= result.pages) break;
        }
        cache = all;
        if (alive) setShifts(all);
      } catch {
        if (alive) setShifts(cache ?? []);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return { shifts };
}
