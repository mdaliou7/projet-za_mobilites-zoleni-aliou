import { Component, computed, input, inject, signal } from '@angular/core';
import { TraficApi } from '../../services/trafic-api';
import {
  LineReport,
  LineReportsResponse,
  disruptionTitle,
  isElevatorOutage,
} from '../../models/trafic.models';
import { LineBadge } from '../../components/line-badge/line-badge';

/** Niveau d'état d'une ligne, du plus grave au plus calme. */
type Niveau = 'bloquante' | 'perturbee' | 'info' | 'normal';

interface EtatLigne {
  report: LineReport;
  niveau: Niveau;
  libelle: string;
  /** Titre de la perturbation la plus grave (absent si trafic normal). */
  titre?: string;
}

const LIBELLES: Record<Niveau, string> = {
  bloquante: 'Trafic interrompu',
  perturbee: 'Trafic perturbé',
  info: 'Information',
  normal: 'Trafic normal',
};

/** Le plus grand nombre = le plus grave. Sert à garder la pire perturbation d'une ligne. */
const GRAVITE: Record<Niveau, number> = { bloquante: 3, perturbee: 2, info: 1, normal: 0 };

/** Traduit le nom de gravité de l'API (`bloquante`, `perturbée`…) en notre niveau. */
function niveauDepuisGravite(nom: string | undefined): Niveau {
  if (nom === 'bloquante') {
    return 'bloquante';
  }
  if (nom === 'perturbée') {
    return 'perturbee';
  }
  return 'info';
}

@Component({
  imports: [LineBadge],
  selector: 'app-trafic',
  styleUrl: './trafic.scss',
  templateUrl: './trafic.html',
})
export class Trafic {
  /** Paramètre de route `/trafic/:lineId`, lié par `withComponentInputBinding()`. */
  readonly lineId = input<string>();
  private readonly traficApi = inject(TraficApi);

  protected readonly modes = [
    { id: 'physical_mode:Metro', label: 'Métro' },
    { id: 'physical_mode:RapidTransit', label: 'RER' },
    { id: 'physical_mode:Tramway', label: 'Tramway' },
    { id: 'physical_mode:LocalTrain', label: 'Train' },
  ];

  protected readonly response = signal<LineReportsResponse | undefined>(undefined);
  protected readonly error = signal<unknown>(undefined);

  protected readonly selectedMode = signal('physical_mode:Metro');
  protected readonly loading = signal(false);

  /**
   * Une entrée par ligne, avec son état. `computed` recalcule ce tableau tout seul chaque fois
   * que `response` change (par exemple après un clic sur un autre mode).
   */
  protected readonly lignes = computed<EtatLigne[]>(() => {
    const res = this.response();
    const perturbations = (res?.disruptions ?? []).filter(
      (d) => d.status === 'active' && !isElevatorOutage(d),
    );

    return (res?.line_reports ?? [])
      .map((report) => {
        let etat: EtatLigne = { report, niveau: 'normal', libelle: LIBELLES.normal };
        // Une perturbation concerne une ligne quand cette ligne figure dans ses objets touchés.
        for (const d of perturbations) {
          if (!d.impacted_objects?.some((o) => o.pt_object.id === report.line.id)) {
            continue;
          }
          const niveau = niveauDepuisGravite(d.severity?.name);
          if (GRAVITE[niveau] > GRAVITE[etat.niveau]) {
            etat = { report, niveau, libelle: LIBELLES[niveau], titre: disruptionTitle(d) };
          }
        }
        return etat;
      })
      .sort((a, b) => GRAVITE[b.niveau] - GRAVITE[a.niveau]); // les lignes en panne d'abord
  });

  constructor() {
    this.chargerMode('physical_mode:Metro');
  }

  /** Appelée au démarrage puis à chaque clic sur un bouton de mode. */
  protected chargerMode(mode: string): void {
    this.selectedMode.set(mode);
    this.loading.set(true);
    this.error.set(undefined);

    this.traficApi.getTrafficReports({ physicalMode: mode, count: 100 }).subscribe({
      next: (response) => {
        this.response.set(response);
        this.loading.set(false);
      },
      error: (erreur) => {
        this.error.set(erreur);
        this.loading.set(false);
      },
    });
  }
}
