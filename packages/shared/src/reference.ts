import type { LngLat } from "./geo.js";

export const httpUserAgent = "ADRRealEstateExperience/0.1 (local development)";

export const referenceProperty = {
  organizationName: "ADR Real Estate",
  organizationSlug: "adr",
  experienceTitle: "West Side II",
  experienceSlug: "west-side-ii",
  title: "Casa mobiliada com 5 suítes e piscina aquecida no West Side II",
  address: "Condomínio West Side II, Campo Comprido",
  neighborhood: "Campo Comprido",
  city: "Curitiba",
  state: "PR",
  country: "BR",
  condominiumName: "Condomínio West Side II",
  position: {
    longitude: -49.3379582,
    latitude: -25.4556388,
  } satisfies LngLat,
  locationSource: "OpenStreetMap way/353248389",
  locationNote:
    "O anúncio não publica o lote. A posição é o Condomínio West Side II no OpenStreetMap.",
  sourceName: "CS7 Brokers",
  sourceUrl: "https://cs7brokers.com.br/imovel/casa-a-venda-no-bairro-campo-comprido-em-curitiba-pr/105",
  sourceRef: "105",
  priceReais: 5990000,
  currency: "BRL",
  privateAreaSqm: 496,
  builtAreaSqm: 510,
  lotAreaSqm: 846,
  bedrooms: 5,
  suites: 5,
  bathrooms: 6,
  parkingSpaces: 4,
  furnished: true,
  solarOrientation: "Norte",
  ageLabel: "18 anos",
  condominiumFeeReais: 2000,
  propertyTaxCents: 1231457,
  contactPhone: "+5541991277007",
  contactPhoneLabel: "(41) 99127-7007",
} as const;

export const orthophoto = {
  kind: "ORTHOPHOTO",
  year: 2019,
  attribution: "Instituto de Pesquisa e Planejamento Urbano de Curitiba",
  upstream: "https://geocuritiba.ippuc.org.br/server/rest/services/Hosted/Ortofotos2019/MapServer/tile/{z}/{y}/{x}",
  proxy: "/tiles/ortho/{z}/{y}/{x}",
} as const;

export const terrain = {
  attribution: "AWS Terrain Tiles",
  upstream: "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
  proxy: "/tiles/terrain/{z}/{x}/{y}",
  encoding: "terrarium",
  maxZoom: 15,
} as const;

export const territoryBounds = {
  west: -49.42,
  south: -25.62,
  east: -49.2,
  north: -25.36,
} as const;
