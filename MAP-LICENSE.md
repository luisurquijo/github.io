# Map data

The street geometry in `assets/monterrey-montemorelos.json.gz` is an extract
of OpenStreetMap data for Monterrey, Montemorelos, and the surrounding region.

- Copyright: © OpenStreetMap contributors.
- Source extract: https://download.geofabrik.de/north-america/mexico.html
- Attribution and license: https://www.openstreetmap.org/copyright
- Database license: Open Database License (ODbL) 1.0.
- License text: https://opendatacommons.org/licenses/odbl/1-0/

The regional geometry is available in the downloadable dataset above under
the same database license. Coordinates are Web Mercator relative to the
`origin` field, quantized to 5 meters. Each road's first coordinate pair is
relative to the previous road's first pair; the following pairs are deltas
from the preceding point. The dataset includes only selected highway geometries;
it is simplified for a portfolio background and is not for navigation.

The data is served from this repository. Visitors do not make map-tile or
geocoding requests to third-party map services.

Adobe Fonts are loaded with the account owner's web-project embed code.
No Adobe font files are stored in this repository.

## Elevation relief

`assets/monterrey-landscape.webp` is an original cartographic rendering made
from Mapzen / AWS Terrain Tiles (Terrarium format), sampled at zoom 11.
Mexico terrain data source: INEGI, Continental relief, 2016.
Global source coverage also includes NASA / USGS SRTM and GMTED2010.
The rendering uses a seeded grain and a custom pigment palette.

- Dataset: https://registry.opendata.aws/terrain-tiles/
- Terrain tile sources and attribution: https://github.com/tilezen/joerd/blob/master/docs/attribution.md
- Mexico source: https://www.inegi.org.mx/temas/relieve/continental/

The elevation texture and its Mercator bounds are hosted locally with the
portfolio. No elevation requests are made to third parties by visitors.
