import { useEffect, useState } from 'react';
import { api, type Analysis } from '../api.ts';
/** Rules, rails and nets for the stored design. Refreshes when the stored version changes. */
export function useAnalysis(id: string, version: number | undefined) { const [a, set] = useState<Analysis | null>(null); useEffect(() => { if (version === undefined) return; let on = true; api<Analysis>(`/projects/${id}/analysis`).then((r) => { if (on) set(r); }).catch(() => {}); return () => { on = false; }; }, [id, version]); return a; }
