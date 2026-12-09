# Scene media and generation

The scene player uses browser-native images and video. MapLibre remains an optional geographic adapter. No replacement world engine has been selected. The supplied Mirai recording shows cuts between interiors, a neighborhood overview, a driver view and a cafe; it does not identify the rendering stack or prove continuous 3D navigation. On 2026-12-08 UTC, this Cloud network returned CONNECT 403 for heymirai.ai and its FAQ, terms and privacy pages, and speedrun.a16z.com/companies/mirai. Earlier claims about model vendors remain unverified. Complete primary-source research before choosing another visual dependency.

## Media approval

An administrator uses `POST /organizations/:organizationId/experiences/:slug/media` with a valid scoped ADMIN/OWNER JWT. The body contains `sceneId`, `commercialUseConfirmed: true`, and up to four `assets`. Each asset requires `kind` (`image` or `video`), HTTPS `url`, `sourceName`, `sourceUrl`, `licenseUrl`, and `fidelity` (`documentary` or `illustrative`). The organization must own the published experience and its active property; the scene must belong to that experience. An empty assets array revokes the scene's media.

Approvals are append-only `media_approval` records in the existing AnalyticsEvent JSONB storage. The verified reviewer subject is recorded in sessionId; timestamps and experience foreign keys use the existing database schema. The latest approval per scene supplies the public journey and personalized profiles. Public analytics cannot write approval, generation-attempt or profile-save events. Approval itself does not fetch media. The separately guarded Visual Generation Engine can download an already approved image from an explicitly allowlisted host after processing and derivative-use confirmations. Administrative approval records a human assertion of commercial rights; it is not an automated legal verification. Reference films are not automatically licensed product assets. Do not approve content without authorization.

## Generative planning

The central gateway accepts one task: selecting existing catalog place IDs for a household and its selected interests. It does not generate images or geographic facts. It uses an OpenAI-compatible HTTPS chat-completions endpoint with JSON output. Activation requires AI_GENERATION_ENABLED=true, AI_ZERO_COST_CONFIRMED=true, AI_PROVIDER_URL, AI_PROVIDER_KEY and AI_MODEL. Supply credentials securely in environment settings. No provider has been authorized or configured in this environment.

Each attempted call is persisted before execution. The default daily limit is 10, capped at 20; the deadline is eight seconds, the response limit is 16 KB, redirects are rejected, and only unique supplied IDs are accepted. Failed/invalid responses retain preference-based selection and report generationStatus=unavailable. Successful plans and model metadata are persisted with profile_save; shared-profile reads reuse that plan without another call. Generative status is shown only when a provider response has actually passed validation. The local concurrency gate applies to one API process; distributed rate coordination must be added before scaling to multiple instances. Cost-zero confirmation must be backed by the provider's actual terms and quota, not assumed from this flag.

## Typography and review

Geist Variable and Fraunces Variable are bundled through Fontsource packages, both OFL-1.1. Production builds no longer download Google Fonts. Scene navigation is a responsive grid rather than a horizontal carousel. World/panorama assets remain unavailable until a supported, tested adapter exists.

Real commercial acceptance still requires authorized imagery covering the street approach, stops and destination. Missing imagery remains explicitly unavailable. Build/test success is not proof of cinematic quality or Mirai/Puro parity.

## External visual processing

The [Visual Generation Engine report](visual-generation-engine.md) documents the implemented Node.js/TypeScript adapters, anonymous ZeroGPU tests, license restrictions, quota ledger, artifact quarantine and generated-media approval. The successful calibration outputs are synthetic test evidence, not real coverage of West Side II. Video generation remains disabled by default. The cinematic player now sequences approved images and videos and persists media playback checkpoints; unsupported world assets remain unavailable.
