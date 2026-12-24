import {
  BoxGeometry, type BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, Float32BufferAttribute, SphereGeometry, TorusGeometry, Uint16BufferAttribute,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Look } from './agents'
import { BODY } from './pose'

type Vec = [number, number, number]

function part(source: BufferGeometry, color: string, position: Vec, scale: Vec = [1, 1, 1]): BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source
  geometry.scale(...scale).translate(...position)
  const { r, g, b } = new Color(color)
  const count = geometry.attributes.position.count
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3)
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.deleteAttribute('uv')
  return geometry
}

const rounded = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 4, r)
const ball = (r: number) => new SphereGeometry(r, 16, 12)
const limb = (radius: number, length: number) => new CapsuleGeometry(radius, length - radius, 4, 12)

/** Gộp các phần cùng một khớp thành một lưới, màu nằm ở đỉnh. */
function join(parts: BufferGeometry[]) {
  const merged = mergeGeometries(parts)
  parts.forEach((geometry) => geometry.dispose())
  return merged
}

function headParts({ shirt, skin, hair, style, accessory }: Look): BufferGeometry[] {
  const dark = '#2a2320'
  const parts = [
    part(new CylinderGeometry(0.06, 0.065, 0.12, 12), skin, [0, 0, 0]),
    part(rounded(0.36, 0.36, 0.34, 0.14), skin, [0, 0.2, 0]),
    part(ball(0.045), skin, [-0.185, 0.19, 0]),
    part(ball(0.045), skin, [0.185, 0.19, 0]),
    part(ball(0.026), dark, [-0.075, 0.2, -0.166], [1, 1.25, 0.5]),
    part(ball(0.026), dark, [0.075, 0.2, -0.166], [1, 1.25, 0.5]),
    part(rounded(0.07, 0.014, 0.012, 0.005), '#a8584a', [0, 0.115, -0.166]),
    // Tóc mái và phần tóc phía sau, chung cho mọi kiểu.
    part(rounded(0.39, 0.16, 0.38, 0.075), hair, [0, 0.335, 0.012]),
    part(rounded(0.385, 0.26, 0.14, 0.065), hair, [0, 0.26, 0.125]),
  ]
  if (style === 'bob') {
    parts.push(
      part(rounded(0.42, 0.34, 0.2, 0.09), hair, [0, 0.17, 0.11]),
      part(rounded(0.07, 0.28, 0.24, 0.034), hair, [-0.19, 0.18, 0.02]),
      part(rounded(0.07, 0.28, 0.24, 0.034), hair, [0.19, 0.18, 0.02]),
    )
  }
  if (style === 'bun') parts.push(part(ball(0.105), hair, [0, 0.45, 0.09]))
  if (style === 'swept') parts.push(part(rounded(0.3, 0.1, 0.24, 0.048), hair, [0.045, 0.42, -0.04]))
  if (style === 'cap') {
    parts.push(
      part(rounded(0.41, 0.16, 0.4, 0.078), shirt, [0, 0.365, 0.01]),
      part(rounded(0.3, 0.025, 0.2, 0.012), shirt, [0, 0.31, -0.24]),
    )
  }
  if (accessory === 'glasses') {
    for (const x of [-0.078, 0.078]) parts.push(part(new TorusGeometry(0.052, 0.009, 6, 18), dark, [x, 0.2, -0.176]))
    parts.push(part(new BoxGeometry(0.05, 0.01, 0.01), dark, [0, 0.205, -0.178]))
  }
  if (accessory === 'headset') {
    parts.push(
      part(new TorusGeometry(0.225, 0.016, 6, 20, Math.PI), dark, [0, 0.21, 0]),
      part(rounded(0.05, 0.12, 0.1, 0.024), dark, [-0.215, 0.19, 0]),
      part(rounded(0.05, 0.12, 0.1, 0.024), dark, [0.215, 0.19, 0]),
      part(new BoxGeometry(0.012, 0.012, 0.17), dark, [-0.205, 0.12, -0.09]),
      part(ball(0.02), dark, [-0.17, 0.115, -0.18]),
    )
  }
  return parts
}

/** Thứ tự các khớp trong khung xương, trái trước phải sau. */
export const JOINTS = ['torso', 'head', 'upperArmL', 'foreArmL', 'upperArmR', 'foreArmR', 'thighL', 'shinL', 'thighR', 'shinR'] as const
export type Joint = (typeof JOINTS)[number]

/** Gắn cả khối vào đúng một khớp, để cả người chỉ là một lưới và một lệnh vẽ. */
function attach(geometry: BufferGeometry, joint: Joint) {
  const { count } = geometry.attributes.position
  const index = JOINTS.indexOf(joint)
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(Array.from({ length: count * 4 }, (_, i) => (i % 4 ? 0 : index)), 4))
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(Array.from({ length: count * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4))
  return geometry
}

/** Mỗi khớp có gốc toạ độ ở điểm xoay; chi buông dọc theo -y, mặt quay về -z. */
export function buildFigure(look: Look): BufferGeometry {
  const { shirt } = look
  const { thigh, shin, upperArm, foreArm } = BODY
  const collar = new Color(shirt).lerp(new Color('#ffffff'), 0.55).getStyle()
  const limbs = {
    head: join(headParts(look)),
    torso: join([
      part(rounded(0.36, 0.44, 0.23, 0.09), shirt, [0, 0.27, 0]),
      part(rounded(0.33, 0.16, 0.22, 0.07), look.trousers, [0, 0.03, 0]),
      part(new CylinderGeometry(0.085, 0.1, 0.05, 14), collar, [0, 0.48, 0]),
      // Thẻ nhân viên
      part(new BoxGeometry(0.07, 0.09, 0.008), '#f4f0e8', [0.08, 0.31, -0.118]),
    ]),
    upperArm: join([
      part(ball(0.068), shirt, [0, 0, 0]),
      part(limb(0.056, upperArm), shirt, [0, -upperArm / 2, 0]),
    ]),
    foreArm: join([
      part(limb(0.046, foreArm - 0.06), look.skin, [0, -(foreArm - 0.06) / 2, 0]),
      part(ball(0.056), look.skin, [0, -foreArm + 0.02, 0], [0.85, 1.05, 1]),
    ]),
    thigh: join([part(limb(0.078, thigh), look.trousers, [0, -thigh / 2, 0])]),
    shin: join([
      part(limb(0.064, shin - 0.05), look.trousers, [0, -(shin - 0.05) / 2, 0]),
      part(rounded(0.125, 0.085, 0.25, 0.04), '#2f2a28', [0, -shin + 0.043, -0.05]),
    ]),
  }
  return join([
    attach(limbs.torso, 'torso'),
    attach(limbs.head, 'head'),
    attach(limbs.upperArm.clone(), 'upperArmL'), attach(limbs.upperArm, 'upperArmR'),
    attach(limbs.foreArm.clone(), 'foreArmL'), attach(limbs.foreArm, 'foreArmR'),
    attach(limbs.thigh.clone(), 'thighL'), attach(limbs.thigh, 'thighR'),
    attach(limbs.shin.clone(), 'shinL'), attach(limbs.shin, 'shinR'),
  ])
}
