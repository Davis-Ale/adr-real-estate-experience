import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { readOverpassPlaces, referenceProperty, type LngLat } from '@adr/shared';
import { PrismaService } from '../database/prisma/prisma.service.js';
import { GeoService } from '../geo/geo.service.js';
import { PlacesService } from '../places/places.service.js';
import fallbackPlaces from './west-side-ii.overpass.json' with { type: 'json' };

@Injectable()
export class CatalogService implements OnModuleInit {
  private readonly logger = new Logger(CatalogService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly places: PlacesService,
    private readonly geo: GeoService,
  ) {}

  async onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.VITEST) {
      return;
    }
    await this.ensureReference();
  }

  async ensureReference() {
    const reference = referenceProperty;
    const organization = await this.prisma.organization.upsert({
      where: { slug: reference.organizationSlug },
      update: { name: reference.organizationName },
      create: { name: reference.organizationName, slug: reference.organizationSlug },
    });

    const propertyData = {
      title: reference.title,
      address: reference.address,
      neighborhood: reference.neighborhood,
      city: reference.city,
      state: reference.state,
      country: reference.country,
      latitude: reference.position.latitude,
      longitude: reference.position.longitude,
      locationSource: reference.locationSource,
      condominiumName: reference.condominiumName,
      sourceName: reference.sourceName,
      sourceUrl: reference.sourceUrl,
      priceReais: reference.priceReais,
      currency: reference.currency,
      privateAreaSqm: reference.privateAreaSqm,
      builtAreaSqm: reference.builtAreaSqm,
      lotAreaSqm: reference.lotAreaSqm,
      bedrooms: reference.bedrooms,
      suites: reference.suites,
      bathrooms: reference.bathrooms,
      parkingSpaces: reference.parkingSpaces,
      furnished: reference.furnished,
      solarOrientation: reference.solarOrientation,
      ageLabel: reference.ageLabel,
      condominiumFeeReais: reference.condominiumFeeReais,
      propertyTaxCents: reference.propertyTaxCents,
      contactPhone: reference.contactPhone,
      status: 'ACTIVE' as const,
    };

    const property = await this.prisma.property.upsert({
      where: {
        organizationId_sourceRef: {
          organizationId: organization.id,
          sourceRef: reference.sourceRef,
        },
      },
      update: propertyData,
      create: {
        ...propertyData,
        organizationId: organization.id,
        sourceRef: reference.sourceRef,
      },
    });

    const experience = await this.prisma.experience.upsert({
      where: {
        organizationId_slug: {
          organizationId: organization.id,
          slug: reference.experienceSlug,
        },
      },
      update: {
        title: reference.experienceTitle,
        propertyId: property.id,
        status: 'PUBLISHED',
      },
      create: {
        organizationId: organization.id,
        propertyId: property.id,
        title: reference.experienceTitle,
        slug: reference.experienceSlug,
        status: 'PUBLISHED',
      },
    });

    const scenes = [
      { position: 0, type: 'NEIGHBORHOOD' as const, title: reference.neighborhood },
      { position: 1, type: 'STREET' as const, title: 'Vias públicas' },
      { position: 2, type: 'PROPERTY' as const, title: reference.condominiumName },
    ];

    for (const scene of scenes) {
      await this.prisma.experienceScene.upsert({
        where: {
          experienceId_position: { experienceId: experience.id, position: scene.position },
        },
        update: {
          type: scene.type,
          title: scene.title,
          latitude: reference.position.latitude,
          longitude: reference.position.longitude,
        },
        create: {
          experienceId: experience.id,
          position: scene.position,
          type: scene.type,
          title: scene.title,
          latitude: reference.position.latitude,
          longitude: reference.position.longitude,
        },
      });
    }

    const neighborhood = await this.prisma.experienceScene.findUnique({
      where: { experienceId_position: { experienceId: experience.id, position: 0 } },
    });
    if (!neighborhood) {
      return;
    }

    const existingPlaces = await this.prisma.place.count({ where: { experienceSceneId: neighborhood.id } });
    if (existingPlaces > 0) {
      return;
    }

    const livePlaces = await this.places.collect(reference.position);
    const collected = livePlaces.length > 0 ? livePlaces : readOverpassPlaces(fallbackPlaces, reference.position);
    if (livePlaces.length === 0) {
      this.logger.warn('OpenStreetMap live query failed. Using the snapshot captured at 2026-12-04T14:24:36Z.');
    }
    if (collected.length === 0) {
      this.logger.warn('No public places were stored for the reference experience');
      return;
    }

    const travel = await this.geo.travelTable(
      reference.position,
      collected.map((place): LngLat => ({ latitude: place.latitude, longitude: place.longitude })),
    );

    await this.prisma.place.createMany({
      data: collected.map((place, index) => ({
        experienceSceneId: neighborhood.id,
        provider: place.provider,
        providerPlaceId: place.providerPlaceId,
        name: place.name,
        category: place.category,
        latitude: place.latitude,
        longitude: place.longitude,
        distanceMeters: travel[index]?.distanceMeters ?? null,
        durationSeconds: travel[index]?.durationSeconds ?? null,
      })),
    });
  }
}
