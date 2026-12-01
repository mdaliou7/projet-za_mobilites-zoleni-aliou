/** API Calculateur (Navitia) : `/stop_areas/{id}/lines`. Sert à retrouver le nom, la couleur et le mode d'une ligne. */

export interface Line {
  /** `line:IDFM:C01371`. */
  id: string;
  /** Nom court affiché sur la pastille : `1`, `A`, `6210`. */
  code?: string;
  name?: string;
  /** Couleurs en hexadécimal, sans `#`. */
  color?: string;
  text_color?: string;
  /** `Métro`, `RER`, `Bus`, `Tramway`, `Train Transilien`… */
  commercial_mode?: { id?: string; name?: string };
  network?: { name?: string };
}

export interface LinesResponse {
  lines?: Line[];
}

/** Lignes indexées par identifiant Navitia, pour les retrouver depuis un `LineRef` des prochains passages. */
export function indexLines(lines: readonly Line[]): Map<string, Line> {
  return new Map(lines.map((line) => [line.id, line]));
}
