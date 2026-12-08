import { GenerativeGateway } from './generative.gateway.js';
import { Injectable, Optional } from '@nestjs/common';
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
  constructor(@Optional() private readonly gateway?: GenerativeGateway) {}

  async plan(experienceId: string, places: RankedPlace[], household: Household, interests: Interest[]) {
    const fallback = this.personalize(places, household, interests);
    const ids = await this.gateway?.plan(experienceId, places, household, interests);
    if (!ids) return { ...fallback, intelligence: { ...fallback.intelligence, generationStatus: this.gateway?.configured() ? 'unavailable' as const : 'disabled' as const } };
    return {
      stops: ids.map((id) => ({ ...places.find((place) => place.id === id)!, interest: null })),
      intelligence: { providerId: 'http-model', modelId: process.env.AI_MODEL ?? null, generated: true, generationStatus: 'generated' as const, costUnits: 0 },
    };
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
