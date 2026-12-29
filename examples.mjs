// Envelope and scale parameters of GDA94 / Geoscience Australia Lambert (EPSG 3112).
// Band count and the choices below are illustrative design inputs.
export const australia = {
  south:-43.7, north:-9.86, lon:134, ellipsoid:'GRS80',
  bands:3, seams:null, reference:[-36,-18]
}
export const north = {
  south:40, north:78, lon:-105, ellipsoid:'WGS84',
  bands:4, seams:null, reference:[49,70]
}
export const islands = {
  south:-48, north:-12, lon:158, ellipsoid:'WGS84',
  bands:3, seams:[-45,-39,-35,-30,-26,-21,-18], reference:[-41,-19]
}
