const base =
  'https://github.com/392781/mint-backgrounds/blob/04cb0dd48ab926a772aee497685f79371c55d95c/mint-backgrounds/'
function photo(credit: string, file: string, cc = false) {
  const dir = file.split('/')[0]
  return {
    credit,
    license: cc ? 'https://creativecommons.org/publicdomain/zero/1.0/' : 'https://unsplash.com/license',
    original: base + file + '.jpg',
    attribution: base + dir + '/Credits_' + dir,
  }
}
export const photos: Record<string, ReturnType<typeof photo>> = {
  andes: photo('Torres del Paine · Marek Piwnicki', 'wilma/mpiwnicki_torres_del_paine'),
  norte: photo('Atacama · Marek Piwnicki', 'wilma/mpiwnick_atacama'),
  bosque: photo('Bosque · Dan Smedley', 'uma/dsmedley_forest'),
  sur: photo('Gotas de lluvia · Nadiya Ploschenko', 'uma/nploschenko_rain_drops'),
  sol: photo('Atardecer · Marek Piwnicki', 'wilma/mpiwnicki_sunset'),
  agua: photo('Agua · Jeremy Bishop', 'sonya/jbishop_water', true),
}

