/** The marks around text of others ("<<<" and ">>>") may not appear inside of it. A space takes their place, so that taking them out never joins two halves to a word or to a new mark. It is done before anything else looks at the text. */
export const unmark = (t: string): string => t.replace(/<{3,}|>{3,}/g, ' ');
