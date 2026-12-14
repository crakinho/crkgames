// Física de carro top-down (modelo bicicleta simplificado).
// Cada modelo tem dirigibilidade própria (data/cars.json → handling): o Uno é leve, o Monza demora a parar,
// o Santana faz curva aberta. Mesmo controle, sensação diferente.
export function updateDriving(car, input, dt, T0) {
  const h = car.handling || {};
  const T = { ...T0, accel: T0.accel * (h.accel ?? 1), brake: T0.brake * (h.brake ?? 1), maxSpeed: T0.maxSpeed * (h.speed ?? 1),
    maxSteer: T0.maxSteer * (h.steer ?? 1), steerSpeed: T0.steerSpeed * (h.steerSpeed ?? 1), drag: T0.drag * (h.brake ?? 1) };
  const gas = input.up ? 1 : 0;
  const back = input.down ? 1 : 0;

  if (gas) car.speed += T.accel * dt;
  if (back) car.speed -= (car.speed > 0 ? T.brake : T.reverseAccel) * dt;

  if (!gas && !back) {
    const d = T.drag * dt;
    car.speed = Math.abs(car.speed) <= d ? 0 : car.speed - Math.sign(car.speed) * d;
  }
  car.speed = Math.max(-T.maxReverse, Math.min(T.maxSpeed, car.speed));

  const target = ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * T.maxSteer;
  car.steer += (target - car.steer) * Math.min(1, T.steerSpeed * dt);

  const wheelbase = car.length * T.wheelbaseRatio;
  car.angle += (car.speed / wheelbase) * Math.tan(car.steer) * dt;
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
}
