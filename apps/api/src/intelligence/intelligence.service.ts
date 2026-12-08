import { Injectable } from '@nestjs/common';
import {
  discoverPlaces,
  personalizePlaces,
  type Household,
  type IntelligenceMeta,
  type Interest,
  type RankedPlace,
  type RankedStop,
} from '@adr/shared';

type ProviderRoute = {
  id: string;
  configured: boolean;
  tasks: string[];
};

@Injectable()
export class IntelligenceService {
  async plan(_experienceId: string, places: RankedPlace[], household: Household, interests: Interest[]) {
    return this.personalize(places, household, interests);
  }

  discover(places: RankedPlace[]): { stops: RankedStop[]; intelligence: IntelligenceMeta } {
    return {
      stops: discoverPlaces(places),
      intelligence: this.route('rank-places'),
    };
  }

  personalize(
    places: RankedPlace[],
    household: Household,
    interests: Interest[],
  ): { stops: RankedStop[]; intelligence: IntelligenceMeta } {
    return {
      stops: personalizePlaces(places, household, interests),
      intelligence: this.route('plan-visit'),
    };
  }

  routes(): ProviderRoute[] {
    return [
      {
        id: 'http-model',
        configured: Boolean(process.env.AI_PROVIDER_URL && process.env.AI_PROVIDER_KEY),
        tasks: [],
      },
      {
        id: 'local-places',
        configured: true,
        tasks: ['rank-places', 'plan-visit'],
      },
    ];
  }

  private route(task: string): IntelligenceMeta {
    const provider = this.routes().find((item) => item.configured && item.tasks.includes(task));
    return {
      generationStatus: 'disabled',
      providerId: provider?.id ?? 'local-places',
      modelId: null,
      generated: false,
      costUnits: 0,
    };
  }
}
