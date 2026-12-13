import * as T from 'three'
let renderer
// The log, ecology book and tackle drawer are mutually exclusive.
export function detailRenderer() {
  return (renderer ??= new T.WebGLRenderer({ alpha: true, antialias: true }))
}
