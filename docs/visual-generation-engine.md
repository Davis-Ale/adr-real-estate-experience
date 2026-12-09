# Visual generation engine: implementation and evidence

Observed on 2026-12-09. Branch `immersive-experience` was fast-forwarded from `cbf45f1` to remote `a3eafcd`, including `dae632a`. The remote branch had no later commit at fetch time. Existing local changes to `apps/web/package.json` and `pnpm-lock.yaml` were preserved. Root `AGENTS.md`, `CONTEXTO_E_EXECUCAO.md` and the original reference films were unavailable. The available web AGENTS, both product documents, relevant history and installed Next.js guides were read. No reference film was copied or claimed as reviewed.

## Actual external tests

[Probe record](evidence/visual-2026-12-09/probe.json) contains Space revisions, runtime responses, endpoint signatures, timestamps, input/output SHA-256 and measured wall time. [Input](evidence/visual-2026-12-09/calibration.png) is an original procedural calibration pattern, authorized for these tests. It is synthetic and depicts no real property, street or establishment.

| Provider | Result | Wall time | Container |
| --- | --- | --- | --- |
| Wan 2.2 Fast | MP4 returned, 25,982 bytes | 8,538 ms | 832 × 496; 1.063 s |
| LTX Video Fast 0.9.8 | MP4 returned, 22,078 bytes | 2,816 ms | 640 × 384; 1.1 s |
| VGGT | Hub metadata HTTP 200; Gradio API info HTTP 500 | No inference | Commercial path blocked |
| SplatAnything | Hub metadata and Gradio API info HTTP 200 | No inference | License review/registration required |

[Wan output](evidence/visual-2026-12-09/wan-calibration.mp4) and [LTX output](evidence/visual-2026-12-09/ltx-calibration.mp4) are actual anonymous ZeroGPU responses. No provider token, credit or paid inference endpoint was used. MP4 structure, dimensions, duration and hashes were validated. Playback decoding and visual quality have not been reviewed in a browser. These files are test evidence and are never seeded into the commercial catalog.

`node scripts/probe-visual.mjs` inspects endpoints without inference. Add `--generate` for two explicit anonymous calibration attempts. Each run gets a separate evidence directory. This diagnostic does not use the production job quota ledger. It never retries, authenticates or purchases additional quota.

## Official conditions and provider selection

[ZeroGPU documentation](https://huggingface.co/docs/hub/spaces-zerogpu) currently lists 2 minutes/day anonymously and 5 minutes/day for a free account, with a reset 24 hours after first use. `xlarge` counts twice. Higher paid tiers may consume prepaid credits automatically beyond quota. ADR deliberately sends no HF credentials. There is no guaranteed uptime, queue duration or remaining anonymous quota. Hosting eligibility is distinct from using an existing Space; no Space was created here.

[Wan base model](https://huggingface.co/Wan-AI/Wan2.2-I2V-A14B-Diffusers) declares Apache-2.0. The community [Fast Space](https://huggingface.co/spaces/prithivMLmods/Wan2.2-Fast) uses additional cbensimon weights and Kijai/Lightx2v components. Complete commercial clearance for that dependency chain is not established by the base model license. Generation remains disabled by default and requires an administrator's recorded license review. The initially assumed model LICENSE file returned 404; the engine now cites the verified model card, and the probe records this correction.

[LTX license 0.X](https://huggingface.co/Lightricks/LTX-Video/blob/main/LTX-Video-Open-Weights-License-0.X.txt) permits uses subject to restrictions and imposes a separate paid license for entities with annual revenue of at least USD 10 million. ADR requires explicit confirmation below that threshold and a rights review per request. No paid license is obtained. The tested [Space](https://huggingface.co/spaces/Lightricks/ltx-video-distilled) runs the 13B 0.9.8 distilled checkpoint. Other LTX versions have separate terms and are not silently substituted.

[VGGT-1B](https://huggingface.co/facebook/VGGT-1B) declares CC-BY-NC-4.0. It cannot be selected for production jobs.

[SplatAnything upstream license](https://github.com/zju3dv/SplatAnything/blob/main/License.txt) requires free registration before organizational project use, including development and testing. No registration was submitted. The [hosted Space license](https://huggingface.co/spaces/ritianyu/SplatAnything/blob/main/License.txt) instead includes HunyuanWorld-Mirror conditions, including territory and scale restrictions. This mismatch and component obligations remain unresolved; the engine blocks it. API discovery is not evidence of reconstruction. No 3D model was generated.

Both tested video endpoints use Gradio's `POST /gradio_api/call/:api_name` followed by the returned event's SSE stream. Wan uses `generate_video` with base64 input/output. LTX uploads to `/gradio_api/upload`, calls `image_to_video` and returns a file URL restricted to that Space's origin. Space revisions and ZeroGPU hardware are checked before inference; drift requires review. Space code pins do not pin all upstream model weights or dependencies.

## Implemented contract

Administrative routes use the existing organization guard and ADMIN/OWNER JWT:

- `POST /organizations/:organizationId/experiences/:slug/visual`
- `GET /organizations/:organizationId/experiences/:slug/visual/:jobId`
- `GET /organizations/:organizationId/experiences/:slug/visual/:jobId/artifact`

Input includes `sceneId`, `provider` (`wan` or `ltx`), an image `sourceUrl` already approved in that scene, an 8–80 character `idempotencyKey`, and true `externalProcessingConfirmed`, `derivativeUseConfirmed`, `licenseReviewConfirmed`. LTX also requires `ltxRevenueBelow10MConfirmed: true`. Optional `motion` is `hold` or `slow-push`; seed defaults to 42 and duration to 2 seconds, capped at 3. Arbitrary prompts, provider URLs, credentials and unsupported models are not accepted.

Configuration defaults off in `apps/api/.env.example`. Enabling requires `VISUAL_GENERATION_ENABLED=true`, `VISUAL_ZERO_COST_CONFIRMED=true`, explicit `VISUAL_INPUT_HOSTS` and a persistent `VISUAL_ARTIFACT_DIR`. `VISUAL_PUBLIC_API_URL` must be HTTPS to construct a publishable candidate. None were enabled on the VPS.

The engine stores a `generation_visual_job` in existing AnalyticsEvent JSONB before network execution. A PostgreSQL transaction advisory lock serializes reservations across API processes. The shared anonymous budget conservatively permits one 120-second reservation per rolling 24 hours across all tenants/providers, without refunds or retries. This is an ADR guard, not a claim about live provider balance. External use from the same IP remains outside its ledger.

The job records tenant, scene, reviewer, confirmations, input provenance/hash, Space revision, model, seed, motion, deadline, state, failure category and output dimensions/hash. Request fingerprints prevent changed parameters reusing an idempotency key. The 180-second wall deadline covers HTTP calls and streaming; interrupted processes are reported after their deadline without resubmitting GPU work. A terminal result event is appended. The POST currently waits for completion; proxies can disconnect sooner. Durable queues and recovery workers remain future work.

Input downloads use a hostname allowlist, public IPv4 resolution pinned to the HTTPS connection, no redirects, MIME/signature checks and an 8 MiB cap. Remote responses have byte limits; output is restricted to a bounded MP4 container. This is container validation, not a full media decoder or an authenticity assessment.

`VisualAdapter` and `VisualArtifactStore` are replaceable through Nest injection tokens `VISUAL_ADAPTERS` and `VISUAL_ARTIFACT_STORE`. The supplied store writes hashed files under tenant-hashed directories with exclusive creation and integrity verification. Multiple instances need a shared persistent store or another implementation. No storage service or GPU was provisioned.

Successful jobs enter `pending_review`. Their candidate must be separately approved using the existing `POST .../media` contract. The registry checks the job's tenant, scene, completion, source and license, and forces generated videos to remain illustrative. The public `GET /experiences/:slug/generated/:jobId?org=...` serves only currently approved artifacts, without caching; revocation removes public access. Reviewer rights assertions remain human responsibilities.

Indexes for the quota and scoped event reads are specified in Prisma and `packages/database/prisma/visual-generation-indexes.sql`. The SQL is unapplied. No database migration, remote DDL or VPS change was executed. `ReconstructionManifest` prepares hashes, provenance, camera/depth/splat/GLB artifacts and explicit unverified scale/geographic registration; unsupported world assets remain unavailable.

## Cinematic player and remaining acceptance

The player sequences all approved images/videos, starts muted video automatically where allowed, advances images after eight visible seconds, and advances scenes only after media completion. Manual establishment detours return to their origin. Scene/media checkpoints preserve video time, image elapsed time and pause intent in session storage, including return from the auxiliary map. Hidden tabs pause and reduced motion disables automatic playback; failures remain explicit. Image movement is a small presentation transform, not reconstructed camera travel. Transitions use an opacity reveal, not a claim of continuous 3D navigation.

The dark palette, Fraunces and existing commercial actions are retained. No map, dashboard or generic product screen was added. [Mirai's FAQ](https://heymirai.ai/faq) supports automated neighborhood personalization; [Puro](https://puro.bidese.com.br/) remains the visual reference. Reading these pages is not equivalent to reviewing the original films or reaching visual parity.

West Side II still needs authorized documentary approach footage, establishment interiors, property coverage and verified lot location. Generated motion cannot establish those facts. The commercial immersive experience remains incomplete until that media and the complete buyer flow are visually validated.

## Verification results

The [final command report](evidence/verification-2026-12-09T19-32-17-871Z.json) records commands, exit codes, duration and output. API and web typechecks, both linters, 47 API tests, four visual HTTP authorization tests and both production builds passed. The full existing E2E suite still fails its original health test with `DATABASE_URL is required`; its four new visual HTTP tests pass. Those HTTP tests use an isolated service fixture and the real guard, not a live PostgreSQL connection. PostgreSQL locking, artifact serving against a real database, and database indexes have not been validated in deployment.

[Environment evidence](evidence/visual-2026-12-09/environment.json) records the browser failure: `The browser access host is unavailable`. No cloud browser validation or screenshots were produced. No paid sandbox, local browser installation or alternative paid service was provisioned. The first sandboxed network calls failed with `EACCES`; approved network access subsequently reached the public Spaces and completed the two anonymous inference tests.

Run `node scripts/verify-visual.mjs` to reproduce the checks with already installed dependencies. It preserves a timestamped report and returns a nonzero exit code whenever a check fails, including the full E2E suite when its database prerequisite is missing. Existing local dependency edits are excluded from the implementation commits.
