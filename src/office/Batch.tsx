import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  BoxGeometry, type BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, type InstancedMesh, type Material,
  Matrix4, MeshBasicMaterial, MeshLambertMaterial, Quaternion, SphereGeometry, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Piece } from './pieces'

const GEOMETRY: Record<Piece['shape'], BufferGeometry> = {
  box: new BoxGeometry(1, 1, 1),
  soft: new RoundedBoxGeometry(1, 1, 1, 3, 0.16),
  cylinder: new CylinderGeometry(0.5, 0.5, 1, 28),
  cone: new ConeGeometry(0.5, 1, 20),
  ball: new SphereGeometry(0.5, 14, 10),
}

const MATERIAL: Record<Piece['material'], Material> = {
  solid: new MeshLambertMaterial(),
  glass: new MeshLambertMaterial({ transparent: true, opacity: 0.16, depthWrite: false }),
  glow: new MeshBasicMaterial({ toneMapped: false }),
}

function Instances({ pieces }: { pieces: Piece[] }) {
  const ref = useRef<InstancedMesh>(null)
  const { shape, material } = pieces[0]

  useLayoutEffect(() => {
    const mesh = ref.current!
    const matrix = new Matrix4()
    const rotation = new Quaternion()
    const euler = new Euler()
    const position = new Vector3()
    const scale = new Vector3()
    const color = new Color()
    pieces.forEach((piece, i) => {
      rotation.setFromEuler(euler.set(piece.tiltX ?? 0, piece.turnY ?? 0, 0, 'YXZ'))
      matrix.compose(position.set(...piece.position), rotation, scale.set(...piece.size))
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color.set(piece.color))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [pieces])

  return (
    <instancedMesh
      ref={ref}
      args={[GEOMETRY[shape], MATERIAL[material], pieces.length]}
      castShadow={material === 'solid'}
      receiveShadow={material === 'solid'}
      dispose={null}
    />
  )
}

/** Gom các khối cùng hình và chất liệu để giảm số lần gọi vẽ. */
export function Batch({ pieces }: { pieces: Piece[] }) {
  const groups = useMemo(() => {
    const map = new Map<string, Piece[]>()
    for (const piece of pieces) {
      const key = `${piece.material}-${piece.shape}`
      const group = map.get(key)
      if (group) group.push(piece)
      else map.set(key, [piece])
    }
    return [...map]
  }, [pieces])
  return groups.map(([key, group]) => <Instances key={`${key}-${group.length}`} pieces={group} />)
}
