# Third-party notices

Sidera is a static browser application. It bundles the runtime dependency below and
derives its catalogue files from the open data sources listed here. All files in
`public/data/` are generated at build time by `scripts/fetch-data.mjs`; none are
committed.

| Component | Version / revision | Author | License | Used for |
| --- | --- | --- | --- | --- |
| Astronomy Engine | 2.1.19 | Don Cross | MIT | Ephemerides, sidereal rotation, coordinate transforms |
| HYG Database | v4.1 (`c7f7f883fe678cc7680169a50ccd7dcc49b060ce`) | David Nash | CC BY-SA 4.0 | Star positions, magnitudes, colours, names |
| d3-celestial constellation lines | `7e720a3de062059d4c5400a379146a601d9010e0` | Olaf Frohn | BSD-3-Clause | Traditional constellation figures |
| d3-celestial constellation names | `7e720a3de062059d4c5400a379146a601d9010e0` | Olaf Frohn | BSD-3-Clause | Latin constellation names |
| OpenNGC NGC/IC catalogue | `be3cd6c5498806a2fbb2f7e0452ef802dbb02be0` | Mattia Verga | CC BY 4.0 | Messier deep-sky objects |
| GeoNames `cities15000` | dump retrieved 2026-12-01 (SHA-256 below) | GeoNames contributors | CC BY 4.0 | Optional offline city search |
| GeoNames `countryInfo` | dump retrieved 2026-12-01 (SHA-256 below) | GeoNames contributors | CC BY 4.0 | Display names for country codes |

## Astronomy Engine 2.1.19

- Source: <https://github.com/cosinekitty/astronomy>
- npm package: `astronomy-engine@2.1.19`
- Author: Don Cross
- License: MIT
- Modifications: none. Consumed as an ES module at runtime.

## HYG Database v4.1

- Source: <https://github.com/astronexus/HYG-Database>
- Pinned commit: `c7f7f883fe678cc7680169a50ccd7dcc49b060ce`
- File: `hyg/CURRENT/hygdata_v41.csv`
- SHA-256: `d9f69fd86bbf90a4e4d52b4c5c53eacfa6dfc0bfdef85bfd94f095e0bebe4ebd`
- Author: David Nash
- License: Creative Commons Attribution-ShareAlike 4.0 International
  (<https://creativecommons.org/licenses/by-sa/4.0/>)
- Modifications (performed by `scripts/fetch-data.mjs`):
  - filtered to stars with apparent magnitude ≤ 7.5;
  - retained only `id`, `hip`, `proper`, `ra`, `dec`, `mag`, `ci`, `bf`, `bayer`,
    `flam`, `con` and `dist` information where needed;
  - removed the Sun entry (id 0), because the Sun is computed from the ephemeris;
  - converted right ascension from hours to degrees;
  - stored `ra`, `dec`, `mag` and B−V colour index as little-endian float32;
  - emitted proper names and Bayer designations separately;
  - missing colour indices are stored as NaN.
- Generated files: `public/data/stars.bin`, `public/data/stars.json`.
- These generated files are adaptations of the HYG database and remain licensed
  under CC BY-SA 4.0. If you redistribute them, keep this attribution and the
  share-alike terms.

## d3-celestial constellation data

- Source: <https://github.com/ofrohn/d3-celestial>
- Pinned commit: `7e720a3de062059d4c5400a379146a601d9010e0`
- Author: Olaf Frohn
- License: BSD 3-Clause
- Files and SHA-256:
  - `data/constellations.lines.json` —
    `294f66bef5d5cf50b1e17f16d2efa1d97a15131612c68dd935adef6e7373e13c`
  - `data/constellations.json` —
    `ab4ae692027cbc042c0d6791a84456a65eb7c55656107fd00c58ff6e55d4d8b2`
- Modifications (performed by `scripts/fetch-data.mjs`):
  - GeoJSON converted to compact arrays;
  - only line vertices and Latin labels retained;
  - coordinates rounded to four decimal places;
  - the 89 label features (88 unique IAU abbreviations; Serpens has two label
    anchors) are preserved.
- Generated file: `public/data/constellations.json`.

## OpenNGC NGC/IC catalogue

- Source: <https://github.com/mattiaverga/OpenNGC>
- Pinned commit: `be3cd6c5498806a2fbb2f7e0452ef802dbb02be0`
- File: `database_files/NGC.csv`
- SHA-256: `54abea0b57b0a103831bfc7a8e3a99a23acfbf4bb581fcf3d8af539cbb826c84`
- Author: Mattia Verga
- License: Creative Commons Attribution 4.0 International
  (<https://creativecommons.org/licenses/by/4.0/>)
- Modifications (performed by `scripts/fetch-data.mjs`):
  - filtered to rows with a Messier number (column `M`);
  - retained only `M`, `Type`, `RA`, `Dec`, `V-Mag`, `MajAx` and `Common names`;
  - converted RA and Dec from sexagesimal to decimal degrees;
  - sorted by Messier number.
- Generated file: `public/data/messier.json`.
- This generated file is an adaptation of the OpenNGC catalogue and remains
  licensed under CC BY 4.0.

## GeoNames

- Source: <https://www.geonames.org/>
- Files: `cities15000.zip` and `countryInfo.txt` from
  <https://download.geonames.org/export/dump/>
- Retrieved: 2026-12-01
- SHA-256:
  - `cities15000.zip` —
    `7fda1933c74aad8f26f54875cde372f03eb30ac89abf0c30198ab0f7e8d1d8d3`
  - `countryInfo.txt` —
    `79f8f59ea01cbb40438bf1856dd6c2ff201f03f8fc72d0530b2646aaf603ef04`
- License: Creative Commons Attribution 4.0 International
  (<https://creativecommons.org/licenses/by/4.0/>)
- Modifications (performed by `scripts/build-cities.mjs`):
  - retained populated places (`featureClass = P`) with population ≥ 2,000,000,
    plus capitals with population ≥ 100,000;
  - removed duplicate name/country combinations;
  - kept only name, ASCII name, country name, latitude, longitude, time zone and
    population;
  - rounded coordinates to three decimal places.
- Generated file: `public/cities.json` (committed; GeoNames dumps are rolling, so
  this file is not regenerated in CI).

## Fonts

No web fonts are downloaded. The interface uses the operating system's UI font
stack.

## Original code

The Sidera application code is published without a license grant. No license is
chosen here for original code; all rights remain with the author. The notices
above apply only to the third-party components they describe.

---

## MIT License (Astronomy Engine)

Copyright © 2019–2026 Don Cross

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in the
Software without restriction, including without limitation the rights to use,
copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the
Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN
AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## BSD 3-Clause License (d3-celestial data)

Copyright © 2015–2026 Olaf Frohn

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.
3. Neither the name of the copyright holder nor the names of its contributors may
   be used to endorse or promote products derived from this software without
   specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS
OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN
IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
