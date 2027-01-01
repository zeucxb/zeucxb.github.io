"""Makes metricas/mapa/, the world map of the Métricas: mundo.json with the countries, and one file for each country,
with its states and cities, that the page only asks for when someone there used the app. Brazil also has one for each
state, with the borders of its cities, asked for when one gets near.

python3 scripts/mapa.py <folder for what it downloads, about 60 MB>

Brazil: IBGE. Other countries and states: Natural Earth (public domain). Other cities: GeoNames (CC BY 4.0).
"""
import collections, gzip, io, json, math, pathlib, sys, unicodedata, urllib.request, zipfile

IBGE = 'https://servicodados.ibge.gov.br/api/'
MAP = IBGE + 'v3/malhas/paises/BR?formato=application/vnd.geo%2Bjson&qualidade=minima&intrarregiao='
FINE = MAP.replace('minima', 'intermediaria')
EARTH = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/'
NAMES = 'https://download.geonames.org/export/dump/'
CACHE = pathlib.Path(sys.argv[1])
TARGET = pathlib.Path(__file__).parent.parent / 'metricas' / 'mapa'
# The whole world is this wide. The projection is the same of the usual web maps.
WORLD = 10000


def read(url, name):
    saved = CACHE / name
    if not saved.exists():
        with urllib.request.urlopen(urllib.request.Request(url, headers={'Accept-Encoding': 'gzip'}), timeout=120) as answer:
            data = answer.read()
        saved.write_bytes(gzip.decompress(data) if data[:2] == b'\x1f\x8b' else data)
    return saved.read_bytes()


def point(lon, lat):
    y = math.log(math.tan(math.pi / 4 + math.radians(max(-80, min(84, lat))) / 2))
    return (lon + 180) / 360 * WORLD, WORLD / 2 - y / (2 * math.pi) * WORLD


def simplify(ring, tolerance):
    """Douglas-Peucker."""
    far = max(range(len(ring)), key=lambda i: math.dist(ring[0], ring[i]))
    keep, pending = {0, far, len(ring) - 1}, [(0, far), (far, len(ring) - 1)]
    while pending:
        a, b = pending.pop()
        (x0, y0), (x1, y1) = ring[a], ring[b]
        length = math.hypot(x1 - x0, y1 - y0) or 1
        best, where = tolerance, None
        for i in range(a + 1, b):
            x, y = ring[i]
            away = abs((x1 - x0) * (y0 - y) - (x0 - x) * (y1 - y0)) / length
            if away > best:
                best, where = away, i
        if where:
            keep.add(where)
            pending += [(a, where), (where, b)]
    return [ring[i] for i in sorted(keep)]


def area_and_center(ring):
    area = x = y = 0
    x2, y2 = ring[0]  # Near zero, so small places do not lose precision.
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        cross = (a - x2) * (d - y2) - (c - x2) * (b - y2)
        area, x, y = area + cross, x + (a + c - 2 * x2) * cross, y + (b + d - 2 * y2) * cross
    return (abs(area) / 2, x2 + x / (3 * area), y2 + y / (3 * area)) if area else (0, x2, y2)


class Shape:
    def __init__(self, geometry, tolerance):
        polygons = geometry['coordinates'] if geometry['type'] == 'MultiPolygon' else [geometry['coordinates']]
        rings = sorted((([point(*p[:2]) for p in polygon[0]]) for polygon in polygons), key=lambda r: -area_and_center(r)[0])
        _, *self.center = area_and_center(rings[0])
        # Islands smaller than what can be seen go out, but never the whole place.
        rings = [simplify(r, tolerance) for i, r in enumerate(rings) if not i or area_and_center(r)[0] > 4 * tolerance ** 2]
        self.rings = [r for i, r in enumerate(rings) if not i or len(r) > 3]

    def path(self, digits):
        return ''.join('M' + 'L'.join(f'{round(x, digits):g} {round(y, digits):g}' if digits < 2 else f'{x:.2f} {y:.2f}' for x, y in r) + 'Z'
                       for r in self.rings)

    def has(self, x, y):
        inside = False
        for ring in self.rings:
            for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]):
                if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
                    inside = not inside
        return inside

    def box(self):
        xs, ys = zip(*(p for r in self.rings for p in r))
        return min(xs), min(ys), max(xs), max(ys)


def plain(text):
    """The same as plain() in metricas/mapa.js."""
    letters = unicodedata.normalize('NFD', (text or '').lower())
    return ''.join(c for c in letters if 'a' <= c <= 'z' or '0' <= c <= '9')


def spot(x, y):
    return [round(x, 1), round(y, 1)]


def save(name, data):
    (TARGET / (name + '.json')).write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')


def brazil():
    names = {str(c['municipio-id']): c for c in json.loads(read(IBGE + 'v1/localidades/municipios?view=nivelado', 'br-nomes.json'))}
    states = {str(c['UF-id']): c['UF-nome'] for c in names.values()}
    result = {'divisas': True, 'estados': {}, 'outros': {}, 'regioes': {}, 'cidades': {}}
    for feature in json.loads(read(MAP + 'UF', 'br-uf.json'))['features']:
        name, shape = states[feature['properties']['codarea']], Shape(feature['geometry'], .2)
        result['estados'][plain(name)] = [name, shape.path(1), *spot(*shape.center)]
    for feature in json.loads(read(MAP + 'municipio', 'br-municipios.json'))['features']:
        city = names.get(feature['properties']['codarea'])
        if city:
            state = plain(city['UF-nome'])
            result['cidades'].setdefault(plain(city['municipio-nome']), []).append(
                [city['municipio-nome'], state, *spot(*Shape(feature['geometry'], .2).center), state])
    assert len(result['estados']) == 27 and sum(map(len, result['cidades'].values())) > 5500
    save('BR', result)


def borders():
    """BR-<state>.json: { linhas: [[x, y, dx, dy, ...]], cidades: [[name, x, y, [[line, ...], ...]]] }, in hundredths.
    A border between two cities is one line, used by both, so simplifying it leaves no gap. ~line goes backwards."""
    names = {str(c['municipio-id']): c for c in json.loads(read(IBGE + 'v1/localidades/municipios?view=nivelado', 'br-nomes.json'))}
    cities = collections.defaultdict(list)
    beside, corners = {}, set()
    for feature in json.loads(read(FINE + 'municipio', 'br-municipios-media.json'))['features']:
        city, geometry = names.get(feature['properties']['codarea']), feature['geometry']
        if not city:
            continue
        rings = [[tuple(p[:2]) for p in ring[:-1]] for polygon in
                 (geometry['coordinates'] if geometry['type'] == 'MultiPolygon' else [geometry['coordinates']]) for ring in polygon]
        cities[plain(city['UF-nome'])].append((city['municipio-nome'], Shape(geometry, .2).center, rings))
        for ring in rings:
            for i, p in enumerate(ring):
                around = {ring[i - 1], ring[(i + 1) % len(ring)]}
                # Where the neighbours change, three places meet, or the coast begins.
                if beside.setdefault(p, around) != around:
                    corners.add(p)
    simple = {}

    def line(points):
        """The same points for both sides, whichever way each one goes."""
        back = points[::-1] < points
        key = tuple(points[::-1] if back else points)
        if key not in simple:
            simple[key] = [(round(x * 100), round(y * 100)) for x, y in simplify([point(*p) for p in key], .04)]
        return key, back

    for state, found in cities.items():
        lines, places, result = {}, [], []
        for name, center, rings in found:
            shape = []
            for ring in rings:
                cuts = [i for i, p in enumerate(ring) if p in corners] or [ring.index(min(ring))]
                parts = []
                for a, b in zip(cuts, cuts[1:] + [cuts[0] + len(ring)]):
                    key, back = line([ring[i % len(ring)] for i in range(a, b + 1)])
                    if key not in lines:
                        lines[key] = len(result)
                        (x, y), *rest = simple[key]
                        flat = [x, y]
                        for c, d in rest:
                            if (c, d) != (x, y):
                                flat += [c - x, d - y]
                                x, y = c, d
                        result.append(flat)
                    parts.append(~lines[key] if back else lines[key])
                shape.append(parts)
            places.append([name, *spot(*center), shape])
        save('BR-' + state, {'linhas': result, 'cidades': places})
    assert len(cities) == 27


def others():
    regions = dict(line.split('\t')[:2] for line in read(NAMES + 'admin1CodesASCII.txt', 'admin1.txt').decode().splitlines())
    with zipfile.ZipFile(io.BytesIO(read(NAMES + 'cities5000.zip', 'c5000.zip'))) as file:
        lines = file.read('cities5000.txt').decode().splitlines()
    cities = collections.defaultdict(list)
    for row in sorted((line.split('\t') for line in lines), key=lambda row: -int(row[14])):
        if not row[7].startswith(('PPLX', 'PPLQ', 'PPLH')):
            cities[row[8]].append(row)
    states = collections.defaultdict(list)
    for feature in json.loads(read(EARTH + 'ne_10m_admin_1_states_provinces.geojson', 'estados.json'))['features']:
        states[feature['properties']['iso_a2']].append(feature)
    for country in sorted(set(cities) | set(states)):
        if country == 'BR' or len(country) != 2 or not country.isalpha():
            continue
        result = {'estados': {}, 'outros': {}, 'regioes': {}, 'cidades': {}}
        shapes = {}
        for feature in states[country]:
            about = feature['properties']
            name = about['name'] or about['name_en']
            if not name:
                continue
            key = plain(name) or plain(about['name_en'])
            if key in shapes:
                key += plain(about['iso_3166_2'])
            shape = shapes[key] = Shape(feature['geometry'], .8)
            result['estados'][key] = [name, shape.path(1), *spot(*shape.center)]
            for other in (about['name_en'], about['gn_name'], about['woe_name'], *(about['name_alt'] or '').split('|')):
                if plain(other) and plain(other) != key:
                    result['outros'].setdefault(plain(other), key)
        for other in set(result['outros']) & set(shapes):
            del result['outros'][other]
        boxes = {key: shape.box() for key, shape in shapes.items()}
        centers, inside = collections.defaultdict(list), collections.defaultdict(collections.Counter)
        for row in cities[country]:
            x, y = point(float(row[5]), float(row[4]))
            state = next((key for key, (x0, y0, x1, y1) in boxes.items() if x0 <= x <= x1 and y0 <= y <= y1 and shapes[key].has(x, y)), None)
            if not state and shapes:
                # On the coast, just out of the simplified outline.
                state = min(shapes, key=lambda key: min(math.dist((x, y), p) for r in shapes[key].rings for p in r))
            region = regions.get(f'{country}.{row[10]}', '')
            centers[region].append((x, y))
            inside[plain(region)][state] += 1
            known = [row[1], state or '', *spot(x, y), plain(region)]
            for name in {plain(row[1]), plain(row[2])} - {''}:
                same = result['cidades'].setdefault(name, [])
                if all(known[1:2] != other[1:2] for other in same):
                    same.append(known)
        # Some states carry the name of the larger region they are in, like Varese with Lombardy.
        for region, states_in in inside.items():
            key, most = states_in.most_common(1)[0]
            if region in result['outros'] and (result['outros'][region] != key or most < .8 * sum(states_in.values())):
                del result['outros'][region]
        for region, places in centers.items():
            if plain(region):
                result['regioes'][plain(region)] = [region, *spot(*(sum(axis) / len(places) for axis in zip(*places)))]
        save(country, result)


def world():
    result = {}
    for feature in json.loads(read(EARTH + 'ne_50m_admin_0_countries.geojson', 'paises.json'))['features']:
        code = feature['properties']['ISO_A2_EH']
        if code != 'AQ':
            shape = Shape(feature['geometry'], 2.5)
            # Without a code it is only drawn, to leave no hole in the map.
            result[code if len(code) == 2 and code.isalpha() else '_' + str(len(result))] = [shape.path(0), *spot(*shape.center)]
    save('mundo', result)


TARGET.mkdir(exist_ok=True)
world()
brazil()
borders()
others()
