"""Makes metricas/mapa.json, the map of Brazil of the Métricas, from the public API of IBGE.

python3 scripts/mapa.py
"""
import gzip, json, math, pathlib, unicodedata, urllib.request

API = 'https://servicodados.ibge.gov.br/api/'
MAP = API + 'v3/malhas/paises/BR?formato=application/vnd.geo%2Bjson&qualidade=minima&intrarregiao='
WIDTH = 1000
# Without the islands far out at sea.
WEST, EAST, NORTH, SOUTH = -74.1, -34.6, 5.4, -33.9
SCALE = WIDTH / (EAST - WEST)
STRETCH = 1 / math.cos(math.radians(15))


def read(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'Accept-Encoding': 'gzip'}), timeout=60) as answer:
        data = answer.read()
    return json.loads(gzip.decompress(data) if data[:2] == b'\x1f\x8b' else data)


def point(lon, lat):
    return round((lon - WEST) * SCALE, 1), round((NORTH - lat) * SCALE * STRETCH, 1)


def outlines(geometry):
    shapes = geometry['coordinates'] if geometry['type'] == 'MultiPolygon' else [geometry['coordinates']]
    return [shape[0] for shape in shapes]


def area_and_center(ring):
    area = x = y = 0
    for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]):
        cross = x0 * y1 - x1 * y0
        area, x, y = area + cross, x + (x0 + x1) * cross, y + (y0 + y1) * cross
    return (abs(area), x / (3 * area), y / (3 * area)) if area else (0, *ring[0])


def center(geometry):
    return point(*max(map(area_and_center, outlines(geometry)))[1:])


def plain(text):
    """The same as plain() in metricas/mapa.js."""
    letters = unicodedata.normalize('NFD', text.lower())
    return ''.join(c for c in letters if 'a' <= c <= 'z' or '0' <= c <= '9')


def main():
    names = {str(city['municipio-id']): city for city in read(API + 'v1/localidades/municipios?view=nivelado')}
    states = {str(city['UF-id']): city['UF-nome'] for city in names.values()}
    result = {'altura': round(point(0, SOUTH)[1]), 'estados': {}, 'cidades': {}}
    for feature in read(MAP + 'UF')['features']:
        name = states[feature['properties']['codarea']]
        path = ''.join('M' + 'L'.join(f'{x:g} {y:g}' for x, y in (point(*p) for p in ring)) + 'Z'
                       for ring in outlines(feature['geometry']) if min(p[0] for p in ring) < EAST)
        result['estados'][plain(name)] = [name, path, *center(feature['geometry'])]
    for feature in read(MAP + 'municipio')['features']:
        city = names.get(feature['properties']['codarea'])
        if city:
            name = city['municipio-nome']
            result['cidades'].setdefault(plain(city['UF-nome']), {})[plain(name)] = [name, *center(feature['geometry'])]
    assert len(result['estados']) == 27 and sum(map(len, result['cidades'].values())) > 5500
    target = pathlib.Path(__file__).parent.parent / 'metricas' / 'mapa.json'
    target.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')


main()
