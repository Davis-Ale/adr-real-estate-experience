import { savedPlanSchema } from '../intelligence/generative.gateway.js';
import { approvedSceneMedia, mediaApprovalSchema } from './media-registry.js';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  categoryLabels,
  journeyScenes,
  orthophoto,
  referenceProperty,
  terrain,
  withinMeters,
  type ExperienceView,
  type Household,
  type Interest,
  type LngLat,
  type ProfileView,
  type PublicPlace,
  type PublicStop,
  type RankedPlace,
  type RouteView,
} from '@adr/shared';
import { analyticsInputSchema, householdSchema, interestSchema, journeyEventSchema, profileInputSchema, routeInputSchema } from '@adr/validation';
import { Prisma } from '@adr/database';
import { PrismaService } from '../database/prisma/prisma.service.js';
import { GeoService } from '../geo/geo.service.js';
import { readBody } from '../http/read-body.js';
import { IntelligenceService } from '../intelligence/intelligence.service.js';

const routeSignatures = {
  approach: 'approach',
  streets: 'streets',
} as const;

@Injectable()
export class ExperiencesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly geo: GeoService,
    private readonly intelligence: IntelligenceService,
  ) {}

  async published(slug: string): Promise<ExperienceView> {
    const experience = await this.requirePublished(slug);
    const places = experience.scenes.flatMap((scene) => scene.places);
    const ranked = places.map((place) => this.rank(place));
    const discovered = this.intelligence.discover(ranked);

    return this.view(experience, this.toPublicStops(discovered.stops, places), discovered.intelligence);
  }

  async createProfile(slug: string, payload: unknown): Promise<ProfileView> {
    const input = readBody(profileInputSchema, payload);
    const experience = await this.requirePublished(slug);
    const property = experience.property;
    if (property.latitude === null || property.longitude === null) {
      throw new BadRequestException('Property position is unavailable');
    }

    const origin = { latitude: property.latitude, longitude: property.longitude };
    let commute: { label: string; position: LngLat } | null = null;
    if (input.commuteQuery) {
      commute = await this.geo.geocode(input.commuteQuery, origin);
      if (!commute) {
        throw new BadRequestException('Endereço não encontrado nesta região');
      }
    }

    const profile = await this.prisma.buyerProfile.create({
      data: {
        organizationId: experience.organizationId,
        experienceId: experience.id,
        shareToken: randomBytes(18).toString('base64url'),
        household: input.household,
        interests: input.interests,
        commuteLabel: commute?.label ?? null,
        commuteLatitude: commute?.position.latitude ?? null,
        commuteLongitude: commute?.position.longitude ?? null,
      },
    });

    const places = experience.scenes.flatMap((scene) => scene.places);
    const personalized = await this.intelligence.plan(experience.id, places.map((place) => this.rank(place)), input.household, input.interests);
    await this.prisma.analyticsEvent.create({
      data: {
        experienceId: experience.id,
        type: 'profile_save',
        metadata: {
          task: 'plan-visit',
          profileId: profile.id,
          modelId: personalized.intelligence.modelId,
          generationStatus: personalized.intelligence.generationStatus,
          providerId: personalized.intelligence.providerId,
          generated: personalized.intelligence.generated,
          costUnits: personalized.intelligence.costUnits,
          stops: personalized.stops.map((stop) => ({ id: stop.id, interest: stop.interest })),
        },
      },
    });

    return {
      journey: (await this.view(experience, this.toPublicStops(personalized.stops, places), personalized.intelligence)).journey,
      shareToken: profile.shareToken,
      household: input.household,
      interests: input.interests,
      commuteLabel: profile.commuteLabel,
      commuteLatitude: profile.commuteLatitude,
      commuteLongitude: profile.commuteLongitude,
      stops: this.toPublicStops(personalized.stops, places),
      intelligence: personalized.intelligence,
    };
  }

  async profile(slug: string, token: string): Promise<ProfileView> {
    const experience = await this.requirePublished(slug);
    const profile = await this.prisma.buyerProfile.findFirst({
      where: { shareToken: token, experienceId: experience.id, organizationId: experience.organizationId },
    });
    if (!profile) {
      throw new NotFoundException();
    }

    const interests = this.readInterests(profile.interests);
    const householdParsed = householdSchema.safeParse(profile.household);
    const household: Household = householdParsed.success ? householdParsed.data : 'couple';
    const places = experience.scenes.flatMap((scene) => scene.places);
    let personalized = this.intelligence.personalize(
      places.map((place) => this.rank(place)),
      household,
      interests,
    );

    const saved = await this.prisma.analyticsEvent.findFirst({ where: { experienceId: experience.id, type: 'profile_save', metadata: { path: ['profileId'], equals: profile.id } }, orderBy: { createdAt: 'desc' } });
    const parsedPlan = savedPlanSchema.safeParse(saved?.metadata);
    const audit = parsedPlan.success ? parsedPlan.data : null;
    if (audit?.generated && Array.isArray(audit.stops) && audit.stops.every((stop) => places.some((place) => place.id === stop.id))) {
      personalized = { stops: audit.stops.map((stop) => ({ ...this.rank(places.find((place) => place.id === stop.id)!), interest: null })), intelligence: { providerId: 'http-model', modelId: audit.modelId ?? null, generated: true, generationStatus: 'generated', costUnits: 0 } };
    }

    return {
      journey: (await this.view(experience, this.toPublicStops(personalized.stops, places), personalized.intelligence)).journey,
      shareToken: profile.shareToken,
      household,
      interests,
      commuteLabel: profile.commuteLabel,
      commuteLatitude: profile.commuteLatitude,
      commuteLongitude: profile.commuteLongitude,
      stops: this.toPublicStops(personalized.stops, places),
      intelligence: personalized.intelligence,
    };
  }

  async route(slug: string, payload: unknown): Promise<RouteView> {
    const input = readBody(routeInputSchema, payload);
    const experience = await this.requirePublished(slug);
    const property = experience.property;
    if (property.latitude === null || property.longitude === null) {
      throw new BadRequestException('Property position is unavailable');
    }

    const home = { latitude: property.latitude, longitude: property.longitude };
    if (input.kind === 'approach') {
      return this.cachedRoute(experience.id, 'approach', routeSignatures.approach, [
        { latitude: home.latitude + 0.014, longitude: home.longitude + 0.011 },
        home,
      ]);
    }

    if (input.kind === 'streets') {
      return this.cachedRoute(experience.id, 'streets', routeSignatures.streets, [
        { latitude: home.latitude, longitude: home.longitude - 0.009 },
        home,
        { latitude: home.latitude, longitude: home.longitude + 0.009 },
      ]);
    }

    const places = experience.scenes.flatMap((scene) => scene.places);
    const place = input.placeId ? places.find((item) => item.id === input.placeId) : null;
    if (input.placeId && !place) {
      throw new NotFoundException();
    }

    const destination = place
      ? { latitude: place.latitude, longitude: place.longitude }
      : input.to;
    if (!destination) {
      throw new BadRequestException('Invalid request');
    }
    if (!withinMeters(home, destination, 80000)) {
      throw new BadRequestException('Destino fora da região da experiência');
    }

    const from = input.from && withinMeters(home, input.from, 20000) ? input.from : home;
    const signature = [
      place?.id ?? 'point',
      from.latitude.toFixed(4),
      from.longitude.toFixed(4),
      destination.latitude.toFixed(4),
      destination.longitude.toFixed(4),
    ].join(':');

    return this.cachedRoute(experience.id, 'detour', signature, [from, destination]);
  }

  async approveMedia(organizationId: string, slug: string, payload: unknown, reviewerId: string) {
    const input = readBody(mediaApprovalSchema, payload);
    const experience = await this.requirePublished(slug, organizationId);
    const ids = new Set(['street', 'property:' + experience.property.id, ...experience.scenes.flatMap((scene) => scene.places.map((place) => 'place:' + place.id))]);
    if (!ids.has(input.sceneId)) throw new BadRequestException('Cena indisponível nesta experiência');
    const saved = await this.prisma.analyticsEvent.create({ data: { experienceId: experience.id, type: 'media_approval', sessionId: reviewerId, metadata: input } });
    return { sceneId: input.sceneId, assets: input.assets.length, approvedAt: saved.createdAt.toISOString() };
  }

  async record(slug: string, payload: unknown): Promise<{ recordedAt: string }> {
    const input = readBody(analyticsInputSchema, payload);
    if (/^(media_|generation_|profile_save$)/.test(input.type)) throw new BadRequestException('Evento reservado');
    const experience = await this.requirePublished(slug);
    const metadata = input.metadata && JSON.stringify(input.metadata).length <= 2000 ? input.metadata : undefined;
    if (input.type === 'journey_scene' || input.type === 'journey_return') {
      const scene = readBody(journeyEventSchema, input.metadata);
      const ids = new Set(['street', 'property:' + experience.property.id, ...experience.scenes.flatMap((item) => item.places.map((place) => 'place:' + place.id))]);
      if (!ids.has(scene.sceneId) || !ids.has(scene.returnTo)) throw new BadRequestException('Cena indisponível nesta experiência');
    }
    const event = await this.prisma.analyticsEvent.create({
      data: {
        experienceId: experience.id,
        type: input.type,
        sessionId: input.sessionId,
        metadata: metadata as Prisma.InputJsonValue | undefined,
      },
    });

    return { recordedAt: event.createdAt.toISOString() };
  }

  private async cachedRoute(experienceId: string, kind: string, signature: string, points: LngLat[]): Promise<RouteView> {
    const existing = await this.prisma.geoRoute.findUnique({
      where: { experienceId_kind_signature: { experienceId, kind, signature } },
    });
    if (existing) {
      return {
        provider: existing.provider,
        kind,
        distanceMeters: existing.distanceMeters,
        durationSeconds: existing.durationSeconds,
        coordinates: this.readCoordinates(existing.coordinates),
      };
    }

    const driven = await this.geo.drive(points);
    if (!driven || driven.coordinates.length < 2) {
      throw new NotFoundException('Percurso não encontrado na malha viária');
    }

    const saved = await this.prisma.geoRoute.create({
      data: {
        experienceId,
        kind,
        signature,
        provider: 'osrm',
        distanceMeters: driven.distanceMeters,
        durationSeconds: driven.durationSeconds,
        coordinates: driven.coordinates,
      },
    });

    return {
      provider: saved.provider,
      kind,
      distanceMeters: saved.distanceMeters,
      durationSeconds: saved.durationSeconds,
      coordinates: driven.coordinates,
    };
  }

  async publishedForOrganization(organizationSlug: string, slug: string) {
    const experience = await this.prisma.experience.findFirst({
      where: {
        slug,
        status: 'PUBLISHED',
        organization: { slug: organizationSlug },
        property: { status: 'ACTIVE', organization: { slug: organizationSlug } },
      },
      select: {
        title: true,
        slug: true,
        property: {
          select: { title: true, city: true, state: true, latitude: true, longitude: true },
        },
        scenes: {
          orderBy: { position: 'asc' },
          select: {
            id: true,
            type: true,
            title: true,
            description: true,
            position: true,
            latitude: true,
            longitude: true,
            places: {
              select: {
                id: true,
                name: true,
                category: true,
                latitude: true,
                longitude: true,
                distanceMeters: true,
                durationSeconds: true,
              },
            },
          },
        },
      },
    });
    if (!experience) {
      throw new NotFoundException();
    }
    return experience;
  }

  private async requirePublished(slug: string, organizationId?: string) {
    const candidates = await this.prisma.experience.findMany({
      where: { slug, status: 'PUBLISHED', property: { status: 'ACTIVE' }, ...(organizationId ? { organizationId } : {}) },
      include: {
        property: { include: { media: { orderBy: { sortOrder: 'asc' } } } },
        scenes: { include: { places: true }, orderBy: { position: 'asc' } },
      },
    });
    const eligible = candidates.filter((item) => item.organizationId === item.property.organizationId);
    if (eligible.length !== 1) {
      throw new NotFoundException();
    }
    return eligible[0]!;
  }

  private rank(place: {
    id: string;
    name: string;
    category: string | null;
    latitude: number;
    longitude: number;
    distanceMeters: number | null;
    durationSeconds: number | null;
  }): RankedPlace {
    return {
      id: place.id,
      name: place.name,
      category: place.category ?? '',
      latitude: place.latitude,
      longitude: place.longitude,
      distanceMeters: place.distanceMeters,
      durationSeconds: place.durationSeconds,
    };
  }

  private toPublic(place: {
    id: string;
    name: string;
    category: string | null;
    latitude: number;
    longitude: number;
    distanceMeters: number | null;
    durationSeconds: number | null;
    provider: string;
  }): PublicPlace {
    return {
      id: place.id,
      name: place.name,
      category: place.category ?? '',
      categoryLabel: categoryLabels[place.category ?? ''] ?? 'Lugar',
      latitude: place.latitude,
      longitude: place.longitude,
      distanceMeters: place.distanceMeters,
      durationSeconds: place.durationSeconds,
      provider: place.provider,
    };
  }

  private toPublicStops(
    stops: Array<RankedPlace & { interest: Interest | null }>,
    places: Array<{
      id: string;
      name: string;
      category: string | null;
      latitude: number;
      longitude: number;
      distanceMeters: number | null;
      durationSeconds: number | null;
      provider: string;
    }>,
  ): PublicStop[] {
    return stops.flatMap((stop) => {
      const place = places.find((item) => item.id === stop.id);
      if (!place) {
        return [];
      }
      return [{ ...this.toPublic(place), interest: stop.interest }];
    });
  }

  private async view(
    experience: Awaited<ReturnType<ExperiencesService['requirePublished']>>,
    stops: PublicStop[],
    intelligence: ExperienceView['intelligence'],
  ): Promise<ExperienceView> {
    const property = experience.property;
    const places = experience.scenes.flatMap((scene) => scene.places).map((place) => this.toPublic(place));
    const media = approvedSceneMedia(await this.prisma.analyticsEvent.findMany({ where: { experienceId: experience.id, type: 'media_approval' }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { metadata: true } }));
    const referencePhone = property.contactPhone === referenceProperty.contactPhone;

    return {
      journey: journeyScenes(
        { id: property.id, name: property.condominiumName ?? property.title, latitude: property.latitude, longitude: property.longitude },
        stops,
        media["property:" + property.id] ?? [],
        media.street ?? [],
        Object.fromEntries(places.map((place) => [place.id, media["place:" + place.id] ?? []])),
      ),
      experience: {
        id: experience.id,
        slug: experience.slug,
        title: experience.title,
      },
      property: {
        id: property.id,
        title: property.title,
        address: property.address,
        neighborhood: property.neighborhood,
        city: property.city,
        state: property.state,
        condominiumName: property.condominiumName,
        latitude: property.latitude,
        longitude: property.longitude,
        locationSource: property.locationSource,
        locationNote:
          property.sourceRef === referenceProperty.sourceRef
            ? referenceProperty.locationNote
            : 'Posição cadastrada para o imóvel.',
        sourceName: property.sourceName,
        sourceUrl: property.sourceUrl,
        sourceRef: property.sourceRef,
        priceReais: property.priceReais,
        privateAreaSqm: property.privateAreaSqm,
        builtAreaSqm: property.builtAreaSqm,
        lotAreaSqm: property.lotAreaSqm,
        bedrooms: property.bedrooms,
        suites: property.suites,
        bathrooms: property.bathrooms,
        parkingSpaces: property.parkingSpaces,
        furnished: property.furnished,
        solarOrientation: property.solarOrientation,
        ageLabel: property.ageLabel,
        condominiumFeeReais: property.condominiumFeeReais,
        propertyTaxCents: property.propertyTaxCents,
        contactPhone: property.contactPhone,
        contactPhoneLabel: referencePhone ? referenceProperty.contactPhoneLabel : property.contactPhone,
      },
      imagery: {
        attribution: orthophoto.attribution,
        year: orthophoto.year,
        orthoTiles: orthophoto.proxy,
        terrainTiles: terrain.proxy,
        terrainMaxZoom: terrain.maxZoom,
      },
      places,
      stops,
      scenes: experience.scenes.map((scene) => ({
        type: scene.type,
        title: scene.title,
        position: scene.position,
      })),
      media: property.media.map((item) => ({
        kind: item.kind,
        url: item.url,
        label: item.label,
        sourceName: item.sourceName,
      })),
      intelligence,
    };
  }

  private readInterests(value: unknown): Interest[] {
    if (!Array.isArray(value)) {
      return [];
    }
    return value.flatMap((item) => {
      const parsed = interestSchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    });
  }

  private readCoordinates(value: unknown): LngLat[] {
    if (!Array.isArray(value)) {
      return [];
    }
    return value.flatMap((item) => {
      if (!item || typeof item !== 'object') {
        return [];
      }
      const point = item as LngLat;
      if (typeof point.longitude !== 'number' || typeof point.latitude !== 'number') {
        return [];
      }
      return [point];
    });
  }
}
