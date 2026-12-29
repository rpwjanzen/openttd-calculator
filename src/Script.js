/// <reference path = "../typings/chartist.d.ts" />
/// <reference path = "../typings/chartist.plugin.legend.d.ts" />
import { Mass } from './Mass.js';
import { Speed } from './Speed.js';
import { Power } from './Power.js';
import { TrackGauge } from './TrackGauge.js';
import { Role } from './Role.js';
import { allEngines } from './Engines.js';


function convertToDisplayUnits(speedUnits, speedsByEngineByDay) {
    const results = [[]];
    for (let i = 0; i < speedsByEngineByDay.length; i++) {
        const arr = speedsByEngineByDay[i];
        const rs = [];
        for (let j = 0; j < arr.length; j++) {
            rs[j] = Speed.MilesPerHour(arr[j]).toSpeedUnit(speedUnits);
        }
        results[i] = rs;
    }
    return results;
}

function getEngines() {
    const trackGauges = getTrackGauges();
    const generation = getGeneration();
    const gameplayMode = getGameplayMode();

    let role = 'All';
    let engines = [];
    if (trackGauges[0] !== TrackGauge.narrow) {
        role = getRole();
    }

    // filter out roles that are not selected
    let matchingRoles = [];
    switch (role) {
        case 'All':
            matchingRoles.push(
                Role.GeneralPurpose,
                Role.LightExpress,
                Role.Express,
                Role.HeavyExpress,
                Role.SuperHeavyExpress,
                Role.UltraHeavyExpress,
            );
            matchingRoles.push(
                Role.GeneralPurpose,
                Role.LightFreight,
                Role.Freight,
                Role.HeavyFreight,
                Role.SuperHeavyFreight,
                Role.UltraHeavyFreight,
            );
            break;

        default:
            switch (role) {
                case 'General Purpose / Express':
                    matchingRoles.push(
                        Role.GeneralPurpose,
                        Role.LightExpress,
                        Role.Express,
                        Role.HeavyExpress,
                        Role.SuperHeavyExpress,
                        Role.UltraHeavyExpress,
                    );
                    break;
                case 'Freight':
                    matchingRoles.push(
                        Role.GeneralPurpose,
                        Role.LightFreight,
                        Role.Freight,
                        Role.HeavyFreight,
                        Role.SuperHeavyFreight,
                        Role.UltraHeavyFreight,
                    );
                    break;
                case 'Railcars / Multiple-Unit Trains and Driving Van Trailers':
                    matchingRoles.push(
                        Role.MailRailcar,
                        Role.PassengerRailcarHighCapacitySuburban,
                        Role.FreightRailcar,
                        Role.PassengerRailcarExpress,
                        Role.MailRailcarExpress,
                        Role.FreightRailcar,
                        Role.DrivingCab,
                        Role.PassengerDrivingCab,
                        Role.MailDrivingCab,
                        Role.InterCityExpress
                    );
                    break;
                case "Gronk! and Lolz":
                    matchingRoles.push(Role.Gronk, Role.Lolz);
                    break;
            }
            break;
    }
    engines = allEngines.filter(x => matchingRoles.indexOf(x.role) !== -1);

    engines = engines.filter(x => trackGauges.includes(x.gauge));

    switch (gameplayMode) {
        case 'Full':
            break;
        case 'Simplified':
            engines = engines.filter(x => x.gameplayMode === gameplayMode);
            break;
    }

    // filter out engines from generations that are not selected
    engines = engines.filter(x => x.generation === generation);

    return engines;
}

function createLabel(maxActualSpeedMph, engine, trainMass) {
    const speedUnits = getSpeedUnits();
    let actualMaxSpeedText = Speed.MilesPerHour(maxActualSpeedMph).toText(speedUnits);
    let maxSpeedText = Speed.MilesPerHour(engine.maxSpeed).toText(speedUnits);

    const minTeKn = trainMass * 35 / 1000;
    const isUnderTe = engine.te < minTeKn;
    const minPowerKwh = minTeKn * engine.maxSpeed * 1.6 / 3.6;
    const isUnderpowered = Power.Hp(engine.power).tokWh() < minPowerKwh;
    const isSlow = maxActualSpeedMph / engine.maxSpeed < 0.77;

    if (isSlow || isUnderTe || isUnderpowered) {
        let en = engine.name + ' \uD83D\uDC0C';
        if (isSlow) {
            en += ` (${actualMaxSpeedText} of ${maxSpeedText}) `;
        } else {
            en += ` (${actualMaxSpeedText}) `;
        }
        return en;
    } else {
        return engine.name + ` (${actualMaxSpeedText}) `;
    }
}

function createLabels(engines, speedMphsByEngineByDay, trainMasses) {
    const engineLabels = [];
    for (let i = 0; i < engines.length; i++) {
        const engine = engines[i];
        const speedMphsByDay = speedMphsByEngineByDay[i];
        const maxActualSpeedMph = speedMphsByDay.reduce((c, acc) => Math.max(c, acc), 0);

        engineLabels.push(createLabel(maxActualSpeedMph, engine, trainMasses[i]));
    }
    return engineLabels;
}

/**
 * Simulates an OpenTTD train accelerating from 0 km-ish/h tick by tick.
 * 1 game tick = 2 physics half-ticks.
 */
function simulateTrainTickByTick({
  powerHp,           // Total engine power in HP
  maxTractiveEffort, // Total max TE in kN
  weightTonnes,      // Total train mass in tonnes
  maxSpeedKmhish,    // Max speed in km-ish/h (e.g., 160 for 100 mph)
  numParts = 1,      // Total vehicles (engines + wagons)
  airDragValue = 0,  // NewGRF air drag property (0 = auto-calculate)
  maxTicks = 100     // Number of game ticks to simulate
}) {
  // 1. Air drag setup
  let airDrag;
  if (airDragValue === 0) {
    airDrag = maxSpeedKmhish <= 10 ? 192 : Math.max(Math.floor(2048 / maxSpeedKmhish), 1);
  } else {
    airDrag = airDragValue === 1 ? 0 : airDragValue;
  }
  const cachedAirDrag = airDrag + Math.floor((3 * airDrag * numParts) / 20);
  const airDragArea = 14;

  // 2. Constants
  const maxTeNewtons = Math.floor(maxTractiveEffort * 1000);
  const powerWatts = powerHp * 746;
  const axleResistance = 10 * weightTonnes;

  // 3. Simulation state
  let speed = 0;             // Current speed in km-ish/h
  let subspeedAccel = 0;     // Fractional speed accumulator (0-255)
  let subspeedPos = 0;       // Fractional sub-tile movement accumulator (0-255)
  let subPositionsMoved = 0; // 16 sub-positions = 1 straight tile

  const tickLog = [];

  for (let tick = 1; tick <= maxTicks; tick++) {
    // OpenTTD runs train movement/acceleration twice per game tick
    for (let half = 0; half < 2; half++) {
      // --- A. Calculate Acceleration (in 1/256th km-ish/h per half-tick) ---
      let resistance = axleResistance;
      resistance += weightTonnes * Math.floor(((speed + 512) * 15) / 512);
      resistance += Math.floor((airDragArea * cachedAirDrag * speed * speed) / 1000);

      let force;
      if (speed > 0) {
        force = Math.floor((powerWatts * 18) / (speed * 5));
        if (force > maxTeNewtons) force = maxTeNewtons;
      } else {
        force = Math.min(maxTeNewtons, powerWatts);
        force = Math.max(force, weightTonnes * 8 + resistance);
      }

      let accel = Math.trunc((force - resistance) / (weightTonnes * 4));
      if (force < resistance && accel === 0) accel = -1;
      if (force > resistance && accel === 0) accel = 1;

      // --- B. Update Speed ---
      const totalSubspeed = subspeedAccel + accel;
      speed += Math.trunc(totalSubspeed / 256);
      subspeedAccel = totalSubspeed % 256;
      if (subspeedAccel < 0) {
        speed -= 1;
        subspeedAccel += 256;
      }

      if (speed > maxSpeedKmhish) {
        speed = maxSpeedKmhish;
        subspeedAccel = 0;
      } else if (speed < 0) {
        speed = 0;
        subspeedAccel = 0;
      }

      // --- C. Advance Position ---
      const moveUnits = subspeedPos + speed;
      subPositionsMoved += Math.floor(moveUnits / 256);
      subspeedPos = moveUnits % 256;
    }

    // Record state at the end of each full game tick
    tickLog.push({
      tick,
      seconds: +(tick * 0.03).toFixed(2), // 1 tick = 30 ms at 1x speed
      speedKmhish: speed,
      tilesTraveled: +(subPositionsMoved / 16).toFixed(3)
    });
  }

  return tickLog;
}

// Example: ~400 HP engine, 80 kN TE, 100 tonnes total weight, 112 km-ish/h max speed
// console.table(
//   simulateTrainTickByTick({
//     powerHp: 400,
//     maxTractiveEffort: 80,
//     weightTonnes: 100,
//     maxSpeedKmhish: 112,
//     numParts: 4,
//     maxTicks: 25
//   })
// );



/**
 * 
 * @param {length: int} engines 
 * @returns 
 */
function calculateEquilibriumSpeeds(engines) {
    const engineCount = getEngineCount();
    const trainLength = getTrainLength();
    const carLength = getCarLength();
    const loadedCarMass = getLoadedCarMass();

    const equilibirumSpeeds = [];
    for (const engine of engines) {
        const engineLength = engine.length / 16;

        const totalEngineLength = engineCount * engineLength;
        const carCount = Math.trunc((trainLength - totalEngineLength) / carLength);
        const totalCarMass = loadedCarMass * carCount;
        const totalTrainMassInTonne = engine.mass * engineCount + totalCarMass;
        const totalEnginePowerInKwh = engine.power * engineCount;
        const totalTeInKn = engine.te * engineCount;
        const eqSpeedMph = calculateEquilibriumSpeed({
            powerHp: totalEnginePowerInKwh,
            maxTeKn: totalTeInKn,
            massTonnes: totalTrainMassInTonne,
            numParts: engineCount + carCount, // engines + wagons
            maxSpeedMph: engine.maxSpeed,
            slopeMassTonnes: 0,
            slopeSteepness: 0,
        });
        const minTeKn = totalTrainMassInTonne * 35 / 1000;
        const isUnderTe = engine.te < minTeKn;
        const minPowerKwh = Power.KilowattHour(minTeKn * engine.maxSpeed * 1.6 / 3.6);
        const isUnderpowered = Power.Hp(engine.power).tokWh() < minPowerKwh;
        const isSlow = eqSpeedMph / engine.maxSpeed < 0.77;
        equilibirumSpeeds.push({ engine: engine, speed: eqSpeedMph, mass: totalTrainMassInTonne, isSlow: isSlow, isUnderTe: isUnderTe, isUnderpowered: isUnderpowered });
    }

    equilibirumSpeeds.sort((a, b) => {
        if (a.isUnderTe && !b.isUnderTe) {
            return 1;
        }
        if (!a.isUnderTe && b.isUnderTe) {
            return -1;
        }
        if (a.isUnderpowered && !b.isUnderpowered) {
            return 1;
        }
        if (!a.isUnderpowered && b.isUnderpowered) {
            return -1;
        }
        if (a.isSlow && !b.isSlow) {
            return 1;
        }
        if (!a.isSlow && b.isSlow) {
            return -1;
        }

        return b.speed - a.speed;
    });
    return equilibirumSpeeds;
}

// { engine: Engine, isSlow: boolean, isUnderTe: boolean, isUnderpowered: boolean, speed: Speed }[]
function displayEquilibriumSpeeds(equilibirumSpeeds) {
    const speedUnits = getSpeedUnits();

    // HTMLTableElement
    const table = document.querySelector('#engine-speeds-table');
    // first row is header row; keep it
    while (table.rows.length > 1) {
        table.deleteRow(-1);
    }

    for (const e of equilibirumSpeeds) {
        const row = table.insertRow(-1);
        const nameCell = row.insertCell(0);

        const engine = e.engine;
        let engineLabel = null;
        if (e.isSlow || e.isUnderTe || e.isUnderpowered) {
            engineLabel = engine.name + ' \uD83D\uDC0C';
        } else {
            engineLabel = engine.name;
        }

        const nameTextNode = document.createTextNode(engineLabel);
        nameCell.appendChild(nameTextNode);

        const speedCell = row.insertCell(1);
        const speedTextNode = document.createTextNode(Speed.MilesPerHour(e.speed).toText(speedUnits));
        speedCell.appendChild(speedTextNode);
    }
}

let requestId = 0;
function recalculateChartDataRequested() {
    const onTimeout = (currentRequestId) => {
        if (requestId !== currentRequestId) {
            return;
        }

        recalculateChartData();
    };

    requestId++;
    window.setTimeout(onTimeout, 500, requestId);
}

let lineChart = null; //: Chartist.Line;
let legend = null; //: Chartist.Plugin;

function recalculateChartData() {
    const engines = getEngines();
    if (engines.length === 0) {
        document.querySelector('#all-trains-filtered').style.display = "block";
        document.querySelector('#chart').style.display = "none";
        return;
    } else {
        document.querySelector('#all-trains-filtered').style.display = "none";
        document.querySelector('#chart').style.display = "block";
    }

    const equilibriumSpeeds = calculateEquilibriumSpeeds(engines);
    // equilibriumSpeeds.length = Math.min(15, equilibriumSpeeds.length);
    engines.length = 0;
    for (const s of equilibriumSpeeds) {
        engines.push(s.engine);
    }

    displayEquilibriumSpeeds(equilibriumSpeeds);

    const engineCount = getEngineCount();
    const trainLength = getTrainLength();
    const carLength = getCarLength();
    const loadedCarMass = getLoadedCarMass();

    const speedsMphByEngineByDay = [];
    const totalTrainMasses = [];
    let topSpeedMph = 0;

    for (const engine of engines) {
        const engineLength = engine.length / 16;
        const totalEngineLength = engineCount * engineLength;
        const carCount = Math.trunc((trainLength - totalEngineLength) / carLength);
        const totalCarMass = loadedCarMass * carCount;
        const totalTrainMass = (engine.mass * engineCount) + totalCarMass;
        totalTrainMasses.push(totalTrainMass);

        const tickLog = simulateTrainTickByTick({
            powerHp: engine.power * engineCount,
            maxTractiveEffort: engine.te * engineCount,
            weightTonnes: totalTrainMass,
            maxSpeedKmhish: engine.maxSpeed * 1.6,
            numParts: engineCount + carCount,
            maxTicks: 74 * 45 // 74 ticks/day * 45 days
        });
        const speedsMph = tickLog.map(x => x.speedKmhish / 1.6);
        topSpeedMph = Math.max(topSpeedMph, speedsMph.reduce((a, b) => Math.max(a,b)));

        speedsMphByEngineByDay.push(speedsMph);
    }

    const engineLabels = createLabels(engines, speedsMphByEngineByDay, totalTrainMasses);
    const speedUnits = getSpeedUnits();
    const data = convertToDisplayUnits(speedUnits, speedsMphByEngineByDay);

    if (data[0] !== undefined) {
        legend = Chartist.plugins.legend({
            legendNames: engineLabels,
        });

        lineChart = new Chartist.Line('#chart', {
            labels: Object.keys(data[0]),
            series: data,
        }, {
            high: Speed.MilesPerHour(topSpeedMph).toSpeedUnit(speedUnits),
            low: 0,
            fullWidth: true,
            axisX: {
                showLabel: true,
                showGrid: false,
                    // Show only every 2nd label and shorten to 3 letters
                labelInterpolationFnc: function(value, index) {
                    return index % (74 * 5) === 0 ? (value / 74) : null;
                },
            },
            showPoint: false,
            plugins: [
                legend
            ]
        });
    }
}

function calculateEquilibriumSpeed({
  powerHp,
  maxTeKn,
  massTonnes,
  numParts,
  maxSpeedMph,
  slopeMassTonnes = 0,
  slopeSteepness = 3,
  airDragProp = 0,
  isMaglev = false,
}) {
    const maxSpeedKmh = maxSpeedMph * 1.6;
  // 1. Unit conversions matching OpenTTD's ground_vehicle.cpp
  const powerWatts = powerHp * 746; // 1 hp = 746 W in OpenTTD
  const maxTeNewtons = maxTeKn * 1000;

  // 2. Air drag coefficient (cached_air_drag)
  let baseAirDrag;
  if (airDragProp === 0) {
    baseAirDrag = maxSpeedKmh <= 10 ? 192 : Math.max(Math.floor(2048 / maxSpeedKmh), 1);
  } else {
    baseAirDrag = airDragProp === 1 ? 0 : airDragProp;
  }
  const cachedAirDrag = baseAirDrag + Math.floor((3 * baseAirDrag * numParts) / 20);
  const airDragArea = 14; // Train::GetAirDragArea() is 14 (6 for road vehicles)

  // 3. Static, rolling, and slope resistances (in Newtons)
  // Axle resistance = 10 N per part; Rolling friction = 35 N per tonne (for trains)
  const axleAndRollingResistance = isMaglev ? 0 : numParts * 10 + massTonnes * 35;
  // Slope resistance = mass_on_slope * slope_steepness * 100 N
  const slopeResistance = slopeMassTonnes * slopeSteepness * 100;
  const constantResistance = axleAndRollingResistance + slopeResistance;

  // Helper to compute net force (Force - Resistance) at a given speed v (km/h)
  const getNetForce = (v) => {
    const airResistance = Math.floor((airDragArea * cachedAirDrag * v * v) / 1000);
    const totalResistance = constantResistance + airResistance;

    let tractiveForce;
    if (isMaglev) {
      tractiveForce = Math.floor(powerWatts / 25);
    } else if (v === 0) {
      tractiveForce = maxTeNewtons;
    } else {
      // Force = Power / v(m/s) = (Power * 18) / (v(km/h) * 5)
      tractiveForce = Math.min(maxTeNewtons, Math.floor((powerWatts * 18) / (v * 5)));
    }

    return tractiveForce - totalResistance;
  };

  // Check if train can even start moving from 0 km/h
  if (getNetForce(0) <= 0) {
    return 0;
  }

  // Check if train still has positive acceleration at its top speed
  if (getNetForce(maxSpeedKmh) >= 0) {
    return maxSpeedKmh / 1.6;
  }

  // 4. Binary search for exact speed where Force == Resistance
  let low = 0;
  let high = maxSpeedKmh;
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (getNetForce(mid) > 0) {
      low = mid;
    } else {
      high = mid;
    }
  }

  return (Math.round(low * 10) / 10) / 1.6;
}

function getSpeedUnits() {
    return document.querySelector('#speedUnits').value;
}
function getTrainLength() {
    return parseFloat(document.querySelector('#trainLength').value);
}
function getEngineCount() {
    return parseInt(document.querySelector('#engineCount').value);
}
function getSi() {
    return parseInt(document.querySelector('#slope').value);
}
function getCarLength() {
    const v = document.querySelector('#carLength').value;
    return parseFloat(v);
}
function getLoadedCarMass() {
    return Mass.Tonne(parseInt(document.querySelector('#carMass').value)).toTonne();
}
function getRole() {
    return document.querySelector('#roles').value;
}
function getTrackGauges() {
    const trackGauge = document.querySelector('#trackGauge').value;
    switch (trackGauge) {
        case TrackGauge.narrow:
            return ["NG"];
        case 'All':
            return ["METRO", "NG", "RAIL"];
        case 'Standard/Electric':
            return ["RAIL"];
        default:
            return [];
    }
}

function getGeneration() {
    return parseInt(document.querySelector('#generation').value, 10);
}

/**
 * 
 * @returns string|null
 */
function getGameplayMode() {
    return document.querySelector('#gameplayMode').value;
}

document.addEventListener('DOMContentLoaded', function () {
    recalculateChartDataRequested();
});

const elementIds = [
    '#speedUnits',
    '#trainLength',
    '#engineCount',
    '#carLength',
    '#carMass',
    '#roles',
    '#trackGauge',
    '#generation',
    '#gameplayMode'
];

for (const elementId of elementIds) {
    document.querySelector(elementId).addEventListener('change', () => recalculateChartDataRequested());
}