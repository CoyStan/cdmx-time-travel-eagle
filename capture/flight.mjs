// A custom cinematic path over the unmodified Canelo city.
// Each waypoint is [seconds, metres] for the trajectory and [seconds, degrees]
// for the vertical field of view, camera heading (az) and upward tilt.
// The frame clock starts at 0.825 s on this spline. The built-in camera looks
// along -Z with Y up. The eagle's nose follows the velocity tangent.
// Bank follows heading rate. The lower-altitude wave and wing contacts are
// rendered by the game's own plume, water and wake passes.
const { sin, cos, PI, hypot, atan2, atan, tan, abs, min, max, exp, sqrt } = Math
const D = PI / 180
const clamp = (x) => Math.min(1, Math.max(0, x))
const S = (a, b, t) => {
  let u = clamp((t - a) / (b - a))
  return u * u * u * (u * (u * 6 - 15) + 10)
}
const bell = (a, b, c, d, t) => S(a, b, t) * (1 - S(c, d, t))
const G = (t, c, w) => exp(-((t - c) ** 2) / (w * w))
function spline(data) {
  const n = data.length,
    x = data.map((a) => a[0]),
    y = data.map((a) => a[1]),
    m = new Float64Array(n),
    u = new Float64Array(n)
  for (let i = 1; i < n - 1; i++) {
    const f = (x[i] - x[i - 1]) / (x[i + 1] - x[i - 1]),
      p = f * m[i - 1] + 2
    m[i] = (f - 1) / p
    const g = (y[i + 1] - y[i]) / (x[i + 1] - x[i]) - (y[i] - y[i - 1]) / (x[i] - x[i - 1])
    u[i] = ((6 * g) / (x[i + 1] - x[i - 1]) - f * u[i - 1]) / p
  }
  for (let i = n - 2; i >= 0; i--) m[i] = m[i] * m[i + 1] + u[i]
  return (t) => {
    let i = 0
    while (i < n - 2 && x[i + 1] <= t) i++
    let h = x[i + 1] - x[i],
      a = (x[i + 1] - t) / h,
      b = 1 - a
    return a * y[i] + b * y[i + 1] + (((a ** 3 - a) * m[i] + (b ** 3 - b) * m[i + 1]) * h * h) / 6
  }
}
const x = spline([
  [-1, -2],
  [0, -1.61],
  [1.6, 0.67],
  [2.7, 1.55],
  [4.45, -0.8],
  [5.4, -0.57],
  [6.8, 2],
  [8, 4.3],
  [9.3, 2],
  [11, 0.58],
  [13, 0.29],
  [15, -6],
  [18, 4],
  [21, 67],
  [24, 228],
  [27, 390],
  [29, 453],
  [30.5, 465],
  [32, 449],
  [34, 403],
  [36, 349],
])
const z = spline([
  [-1, 293],
  [0, 269],
  [3, 197],
  [5.2, 144.2],
  [7, 101],
  [10, 29],
  [12, -19],
  [15, -115],
  [18, -254],
  [21, -406],
  [24, -552],
  [27, -622],
  [29, -613],
  [30.5, -580],
  [32, -533],
  [34, -483],
  [36, -440],
])
const rise = spline([
  [5.39, 2.06],
  [5.67, 4.2],
  [6, 6.91],
  [6.9, 10.78],
  [8, 12.4],
  [9, 15.5],
  [10, 22.8],
  [11, 33.4],
  [12, 46.5],
  [13, 63],
  [15, 94],
  [18, 176],
  [21, 330],
  [24, 500],
  [27, 649],
  [30, 728],
  [32, 742],
  [34, 741],
  [36, 728],
])
function y(t) {
  if (t < 4.98)
    return 0.238 + 2.02 * (1 - S(-1.0, 1.72, t)) + 0.011 * sin(3.07 * t) * (1 - S(4.76, 4.98, t))
  if (t < 5.7) {
    const u = (t - 4.98) / 0.72
    return (
      0.238 +
      0.72 *
        u *
        u *
        ((3 * (rise(5.7) - 0.238)) / 0.72 -
          diff(rise, 5.7) +
          u * (diff(rise, 5.7) - (2 * (rise(5.7) - 0.238)) / 0.72))
    )
  }
  return rise(t)
}
const lens = spline([
  [-1, 51],
  [1.3, 47],
  [3.2, 49],
  [5.3, 50],
  [7, 53],
  [11, 53],
  [14.5, 50],
  [18, 47],
  [21, 48],
  [24, 54],
  [27, 65],
  [30, 76],
  [32, 78],
  [34, 78],
])
const az = spline([
  [-1, 2],
  [0, -3],
  [1.7, -5],
  [3.4, 6],
  [5.2, 0],
  [6.55, -5],
  [8, -4],
  [10, 4],
  [12, 0],
  [14, 6],
  [16, 3],
  [18, -12],
  [21, -51],
  [24, -128],
  [27, -192],
  [30, -217],
  [32, -220],
  [34, -218],
])
const tilt = spline([
  [-1, -10],
  [0, -6],
  [1.6, -4.5],
  [3.2, -5.5],
  [5.3, -5],
  [6.9, 1],
  [8, 2.6],
  [9.7, 7.4],
  [11.75, 10.2],
  [13, 5],
  [14.75, -6],
  [17, -5],
  [19, -1],
  [21, -8],
  [24, -23],
  [27, -39],
  [30, -51.5],
  [32, -54.5],
  [34, -56.5],
])
const distance = spline([
  [-1, 4.2],
  [0, 3.55],
  [1.2, 3.43],
  [2.8, 3.98],
  [5.2, 3.56],
  [6.8, 4.03],
  [8, 4.38],
  [10.2, 4.18],
  [12.4, 3.84],
  [15, 4.81],
  [18, 4.71],
  [21, 3.95],
  [24, 4.23],
  [27, 4.02],
  [30, 3.44],
  [32, 3.11],
  [34, 3.06],
])
const diff = (f, t, h = 0.005) => (f(t + h) - f(t - h)) / (2 * h)
// Continue through the south heading without a 360-degree jump.
const heading = (t) => {
  const a = atan2(-diff(x, t), -diff(z, t))
  return t > 26 && a > 0 ? a - 2 * PI : a
}
const speed = (t) => hypot(diff(x, t), diff(z, t))
const roll = (t) => atan((diff(heading, t, 0.3) * min(36, speed(t))) / 9.81)
export function pose(g, s, t, dt, time) {
  const pos = [x(t), y(t), z(t)]
  const vx = diff(x, t),
    vy = diff(y, t),
    vz = diff(z, t)
  const yaw = heading(t),
    yawRate = diff(heading, t, 0.25),
    pitch = atan2(diff(y, t, 0.32), speed(t))
  const bank = (0.74 - 0.2 * S(19, 23, t)) * roll(t + 0.12) + 0.021 * sin(2.26 * t)
  const skim = 1 - S(0.275, 0.65, pos[1])
  const wing =
    0.74 * bell(5.46, 5.92, 6.9, 7.63, t) +
    0.94 * bell(9.15, 10.06, 13.24, 14.02, t) +
    0.86 * bell(15.14, 16.22, 19.45, 20.67, t) +
    0.57 * bell(22.23, 23.3, 24.38, 25.7, t)
  const phase = 2 * PI * (1.65 * t + 0.12 * sin(t * 1.38)) + 0.6
  const sp = hypot(vx, vy, vz)
  Object.assign(s, {
    vx,
    vy,
    vz,
    yaw,
    heading: -yaw,
    bank,
    glide: pitch,
    pitch,
    slope: pitch,
    speed: sp,
    airspeed: sp,
    yawRate,
    skim,
    phase,
    strokePower: wing,
    cadence: 1.65,
    altitude: pos[1],
    floor: 0,
    elapsed: t + 4,
    distance: t * 24,
    near: 1 - S(2, 9, pos[1]),
    load: min(1, 0.3 * abs(bank) + 0.5 * wing),
    manual: false,
    tuck: 0,
    turn: bank * 1.1,
    flap: wing,
    gust: 0.1,
    shear: 0.1 * sin(t * 2),
    liftG: 1 + 0.31 * wing,
  })
  s.p.set(...pos)
  const e = g.eagle
  e.root.visible = true
  e.root.position.copy(s.p)
  e.root.position.y += 0.023 * (1 - skim) * sin(1.72 * t)
  e.root.rotation.set(pitch + 0.033 * sin(2.1 * t) * (1 - skim), yaw, bank)
  e.update(dt, { ...s, time, above: [0, 0] })
  // Duck below the bridge deck before rising above the flower canoe.
  const fov = lens(t),
    d = distance(t) - 0.4 * G(t, 5.275, 0.78),
    azimuth = az(t) * D,
    el = (tilt(t) + 6.3 * G(t, 5.52, 0.82)) * D
  const yFr =
    0.666 -
    0.149 * G(t, 5.46, 0.49) +
    0.036 * G(t, 3, 1.5) -
    0.093 * G(t, 11.4, 2.7) -
    0.078 * G(t, 24.16, 1.93) +
    0.047 * S(25.5, 30, t) -
    0.088 * G(t, 29.89, 1.04)
  const aim = el - atan((yFr - 0.5) * 2 * tan((fov * D) / 2))
  const camRoll = 0.115 * bank - 0.031 * G(t, 3.7, 1.15) + 0.017 * G(t, 7, 1.32)
  const { camera: c } = g
  c.fov = fov
  c.position.set(
    pos[0] + sin(azimuth) * d * cos(aim),
    pos[1] - d * sin(aim),
    pos[2] + cos(azimuth) * d * cos(aim),
  )
  c.rotation.set(el, azimuth + 0.066 * S(27.6, 33.7, t), camRoll)
  return { pos, yaw, pitch, bank, cam: c.position.array(), angle: c.rotation.array(), fov }
}
export async function route({ g, s }, fps = 120, from = 0) {
  const dt = 1 / fps
  let t = from
  await g.lab.shot({ start: [x(t), y(t), z(t), heading(t), speed(t)], at: 4 + t, settle: 0 })
  // Override only the pilot step in this process. lab.tick still renders the live scene.
  let step = g.pilot.update
  let now
  g.pilot.update = (_, time) => {
    now = pose(g, s, t, dt, time)
  }
  g.view.resetHistory()
  return {
    tick(next) {
      t = next
      g.lab.tick({}, dt)
      return now
    },
    end() {
      g.pilot.update = step
      g.view.resetHistory()
    },
  }
}
