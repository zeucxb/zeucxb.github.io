// Where the devices are, by state and by city, only as totals. The same for every app.
import { bars, card, chosenDates, dayIn, el, isToday, number, periodName, plusDays, table, tile } from '/metricas/comum.js'
import { drawMap } from '/metricas/mapa.js'

// Google writes the states of Brazil in English and without accents.
const brazil = {
  Acre: 'Acre', Alagoas: 'Alagoas', Amapa: 'Amapá', Amazonas: 'Amazonas', Bahia: 'Bahia', Ceara: 'Ceará', 'Federal District': 'Distrito Federal',
  'Espirito Santo': 'Espírito Santo', Goias: 'Goiás', Maranhao: 'Maranhão', 'Mato Grosso': 'Mato Grosso', 'Mato Grosso do Sul': 'Mato Grosso do Sul',
  'Minas Gerais': 'Minas Gerais', Para: 'Pará', Paraiba: 'Paraíba', Parana: 'Paraná', Pernambuco: 'Pernambuco', Piaui: 'Piauí',
  'Rio de Janeiro': 'Rio de Janeiro', 'Rio Grande do Norte': 'Rio Grande do Norte', 'Rio Grande do Sul': 'Rio Grande do Sul', Rondonia: 'Rondônia',
  Roraima: 'Roraima', 'Santa Catarina': 'Santa Catarina', 'Sao Paulo': 'São Paulo', Sergipe: 'Sergipe', Tocantins: 'Tocantins'
}
const countries = new Intl.DisplayNames('pt-BR', { type: 'region' })

export function stateName(country, state) {
  const name = (state || '').replace(/^State of /, '')
  return country === 'BR' && Object.hasOwn(brazil, name) ? brazil[name] : name
}

/** "Ceará", or "Lyon, França" out of Brazil. */
const place = (country, ...names) => [...names, country === 'BR' ? '' : /^[A-Z]{2}$/.test(country) ? countries.of(country) : ''].filter(Boolean).join(', ')
  || (country === 'BR' ? 'Brasil, sem estado' : 'Não identificada')

/** What each device did in the period, by day. The Analytics counts today as one of the days. */
export function within(devices, range, { dias: days, fuso: timeZone }) {
  const dates = chosenDates() || (isToday() && { from: days.at(-1), to: days.at(-1) })
  // One day more on each side covers any time zone: it saves asking the day of most events.
  const from = dates ? Date.parse(plusDays(dates.from, -1)) : Date.now() - range * 864e5
  const to = dates ? Date.parse(plusDays(dates.to, 2)) : Infinity
  const inside = ([at]) => {
    if (at < from || at >= to || !dates) return at >= from && at < to
    const day = dayIn(at, timeZone)
    return day >= dates.from && day <= dates.to
  }
  return devices.filter(({ pessoas }) => pessoas[range]).map((device) => ({
    ...device, people: device.pessoas[range], uso: device.uso.filter(inside), eventos: device.eventos.filter(inside)
  }))
}

/** mapped: who goes on the map, which needs the journeys; the totals and the devices, by model and city, come from the Analytics. */
export function drawRegions(saved, range, mapped, devices = []) {
  const regions = saved?.data.regioes?.[range]
  if (!regions) return [card('Regiões', '', el('p', { class: 'nota' }, 'Os números por região ainda não chegaram.'))]
  const label = saved.data.rotulo || periodName(saved.data.dias.at(-1))
  const { estados: states, cidades: cities, linhas: [allStates, allCities] } = regions
  const accessory = Boolean(saved.data.acessorio)
  const empty = () => el('p', { class: 'nota' }, 'Ninguém no período.')
  const rest = (shown, all) => all > shown ? el('p', { class: 'nota' }, `Mostra os ${number.format(shown)} primeiros de ${number.format(all)}.`) : ''
  return [
    el('p', { class: 'nota' }, 'O lugar vem do endereço de internet, não do GPS: a cidade pode errar, e o estado costuma ser mais confiável. '
      + 'Um aparelho visto em dois lugares conta nos dois.'),
    drawMap(mapped, saved.data.rotulo ? null : { ...regions, paises: saved.data.periodos[range].paises, aparelhos: within(devices, range, saved.data) }),
    el('section', { class: 'numeros', 'aria-label': label },
      tile('Estados ou regiões', states.filter(([, state]) => state).length, label),
      tile('Cidades', allCities, label),
      tile('Países', new Set(states.map(([country]) => country).filter(Boolean)).size, label)),
    el('div', { class: 'dupla' },
      card('Estados', `Aparelhos. ${label}`, states.length
        ? bars(states.slice(0, 10).map(([country, state, people]) => [place(country, stateName(country, state)), people])) : empty()),
      card('Cidades', `Aparelhos. ${label}`, cities.length
        ? bars(cities.slice(0, 10).map(([country, state, city, people]) => [place(country, city, stateName(country, state)), people])) : empty())),
    card('Estado por estado', accessory ? 'Aparelhos, quantos compraram e quantos usaram com acessório' : 'Aparelhos e quantos compraram',
      states.length ? el('div', { class: 'eventos' }, table(['Estado', 'Aparelhos', 'Compraram', ...(accessory ? ['Com acessório'] : [])],
        states.map(([country, state, ...numbers]) => [place(country, stateName(country, state)), ...numbers]))) : empty(), rest(states.length, allStates)),
    card('Cidade por cidade', 'Os nomes vêm do Google, sem acento',
      cities.length ? el('div', { class: 'eventos' }, table(['Cidade', 'Aparelhos'],
        cities.map(([country, state, city, people]) => [place(country, city, stateName(country, state)), people]))) : empty(), rest(cities.length, allCities))
  ]
}
