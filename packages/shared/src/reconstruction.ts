export type ReconstructionManifest = {
  version: 1;
  organizationId: string;
  experienceId: string;
  sceneId: string;
  state: 'unavailable' | 'research-only' | 'pending-review' | 'approved';
  provider: string;
  model: string;
  revision: string;
  licenseUrl: string;
  commercialUseReviewed: boolean;
  inputs: Array<{ sourceUrl: string; licenseUrl: string; sha256: string; capturedAt?: string }>;
  artifacts: Array<{ kind: 'camera-poses' | 'depth' | 'point-cloud' | 'gaussian-splat' | 'glb'; sha256: string; url: string }>;
  coordinateSystem: 'local-unregistered';
  metricScaleVerified: false;
  geographicRegistrationVerified: false;
};
