# BGD — Licensing and attribution policy

**Project founder and author of the concept:** Oleg Nikolaevich Sakharov (Сахаров Олег Николаевич), rubimtech.  
**Copyright:** © 2026 Oleg Nikolaevich Sakharov and respective contributors, for their respective original, copyrightable contributions.  
**Effective:** 2026-12-28. This is a scope-based licensing policy, not a blanket grant of rights to everything in this public repository.

## 1. License map

| Material | License | Scope |
|---|---|---|
| BGD software core, schemas and SDK | [Apache-2.0](LICENSES/Apache-2.0.txt) | Original, licensable BGD code in the repository, including packages/core, packages/adapter-sdk, packages/editor-core, packages/host-bridge, first-party application/tools and tests; machine-readable JSON schemas in spec/. Exceptions below take precedence. |
| Viewer and web renderer | [MIT](LICENSES/MIT.txt) | Original, licensable code in packages/viewer-sdk and packages/adapter-three. Commercial use, modification, redistribution and closed-source integration are permitted under MIT terms. Embedded dependencies retain their own licenses. |
| Specification text and documentation | [CC-BY-4.0](LICENSES/CC-BY-4.0.txt) | Original licensable prose in README.md, docs/ and textual specifications in spec/. Other documentation and embedded code respect explicitly identified licenses. Third-party quotations/materials excluded. |
| Component models, sample data, assets | Per-item explicit license | catalog/, library/, supplied assets, reference data and fixture models are excluded from blanket code/documentation grants. Open first-party demo models may receive CC-BY-4.0 or a separately chosen open license after rights verification. Unmarked material has no additional license grant from this policy. |
| Third-party code and data | Respective original terms | Existing rights, notices, attribution requirements and licenses continue to apply. This policy cannot relicense material outside the licensor's authority. |

Path-based grants are limited to contributions owned by, or validly licensable by, the indicated copyright holders. Existing valid per-file license notices take precedence for those files. If scope or rights are unclear, clarify them before redistribution; do not infer a grant from public visibility alone.

## 2. Open standard and independent commercial implementations

Implementing BGD, building independent software, integrating the viewer, making proprietary BGD-compatible products and selling component libraries are intended to be permitted under the applicable license terms. No requirement to disclose separately developed proprietary applications is imposed by the Apache-2.0 or MIT license on the licensed code.

Apache-2.0 includes a limited patent grant from contributors concerning applicable patent claims as stated in its text. CC-BY-4.0 licenses copyright and certain related rights, not patent or trademark rights. A broader royalty-free specification patent commitment/governance policy is a separate matter and has not been adopted by this document.

The open BGD standard and reference implementations are independent of commercial products such as INGENIUM BIM-OS. No source code, project information, credentials, closed catalog data or service rights from a separate commercial platform are licensed by this repository.

## 3. Component catalog and mixed access

Component content may be open, commercially licensed, manufacturer-controlled, private or project-specific. These are distribution/access categories, not SPDX licenses.

- **Open:** component is explicitly licensed for reuse under the stated open license.
- **Commercial:** licensed under an explicit commercial agreement; terms may permit use in commercial projects without permission to redistribute source models.
- **Manufacturer:** rights are specified by the manufacturer or relevant rights holder.
- **Private:** internal library, not publicly distributed.
- **Project-specific:** provisioned to authorised users of a specified project under applicable terms.
- **Unreviewed:** rights unclear or license absent; status for review, not a free-use grant.

Demo files that resemble a real product, use manufacturer dimensions, names or marks, or were migrated from legacy sources must be reviewed independently. Synthetic provenance does not automatically establish all necessary rights. A model's copyright, database rights, trademarks, industrial design rights, patents and rights in source documents may be distinct.

Do not upload genuinely private or commercially restricted source models to public Git. Use an authorised private registry/store. Access control is enforcement at the service layer, not a substitute for license terms. Public source files already granted under valid open licenses cannot generally have existing compliant users' license rights revoked simply by changing the catalog or adding a paywall; new revisions can be licensed separately where authorised.

## 4. Model metadata and registry contracts

BGD 0.5.0 already permits object.license and assets[*].license as strings. Use the existing schema, specifying the applicable license identifier or reference for each model and asset; this policy does not alter the schema. Examples: CC-BY-4.0, Apache-2.0, MIT, or a separately documented custom terms reference. Do not assign an SPDX identifier that does not apply to the material.

The future registry/license manifest should link the exact definition ID, revision and hash to rights holder, attribution, source provenance, applicable license/terms version, access class, entitlement, dependencies and restrictions. Access class must remain separate from legal license; a private copy may be open-licensed and a publicly viewable demonstration may have restrictive terms.

Package/export validation should aggregate notices and check relevant license compatibility across referenced components/assets without silently applying one model's license to all dependencies. Exact commercial export rights need review; AI generation or format conversion does not automatically remove source licensing restrictions. The enforcement specification and schema extensions require separate ADR and implementation.

## 5. Attribution and contribution policy

Credit BGD as founded by Oleg Nikolaevich Sakharov (Сахаров Олег Николаевич). The author of the project concept is distinct from individual contributors and third-party rights holders. Maintain contributor credits and third-party notices as appropriate. No universal legal ownership claim over AI-assisted outputs, non-copyrightable ideas or third-party contributions is made.

Redistribution must preserve required license notices and attribution according to the particular applicable license. For licensed documentation, appropriate attribution, a license reference and modification indication are required as specified in CC-BY-4.0. For MIT software, preserve copyright and permission notices. For Apache-2.0 software, follow its redistribution and NOTICE provisions where applicable.

Contributors must have authority to submit their contributions under the license applicable to the destination and preserve all required third-party notices. A formal DCO/CLA and standard governance/patent policy may be adopted separately; none is silently introduced here.

## 6. Source texts

- [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0)
- [MIT License](https://opensource.org/license/mit)
- [CC BY 4.0 legal code](https://creativecommons.org/licenses/by/4.0/legalcode.en)
- [NOTICE](NOTICE)

Before redistributing the existing full catalog or publishing a formal release, complete a rights/provenance inventory for legacy and manufacturer-related models, dependencies and assets. This policy does not claim that inventory has been completed.
