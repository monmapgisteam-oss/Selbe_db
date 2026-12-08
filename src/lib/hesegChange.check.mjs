/** Offline regression: actual ArcGIS geometries, independent of service credentials. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Polygon from '@arcgis/core/geometry/Polygon.js';
import Polyline from '@arcgis/core/geometry/Polyline.js';
import * as geometryEngine from '@arcgis/core/geometry/geometryEngine.js';
import { dedupeZoneCodes, measureChangeGeometry, sourceChangePieces, changeMeasurementState, compareChangeQuantity, CHANGE_ITEMS, strayFree, strayMargin, changeBoxUnion } from './hesegChange.ts';
import { polygonCenterlines } from './polygonCenterline.ts';
import { LAYER_BY_ID, layerUrl } from './services.ts';
import { PLAN2D_LAYERS } from './plan2d.ts';

const rect = (xmin, ymin, xmax, ymax, reverse = false) => {
  const ring = [[xmin, ymin], [xmax, ymin], [xmax, ymax], [xmin, ymax], [xmin, ymin]];
  return new Polygon({ spatialReference: { wkid: 3857 }, rings: [reverse ? ring.reverse() : ring] });
};
const close = (actual, expected, tolerance = 0.01) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≈ ${expected}`);

// Valid counterclockwise road polygons have negative SDK signed area; never report zero.
const road = rect(0, 0, 1000, 20);
assert.ok(geometryEngine.geodesicArea(road, 'square-meters') < 0);
assert.ok(measureChangeGeometry(road, 'area') > 19_000);
close(measureChangeGeometry(road, 'area'), measureChangeGeometry(rect(0, 0, 1000, 20, true), 'area'));

// Only actual polyline geometry may enter length totals; polygon perimeter is rejected.
const line = new Polyline({ spatialReference: { wkid: 3857 }, paths: [[[0, 0], [1000, 0]]] });
close(measureChangeGeometry(line, 'len'), 1000);
assert.throws(() => measureChangeGeometry(road, 'len'), /centerline/);
assert.equal(measureChangeGeometry(line, 'area'), 0);
assert.equal(measureChangeGeometry(road, 'count'), 1);

// Both old and new road quantities must use the same boundary, preserving actual area.
const boundary = rect(0, -10, 500, 40);
const clipped = geometryEngine.intersect(road, boundary);
assert.ok(clipped);
close(measureChangeGeometry(clipped, 'area'), measureChangeGeometry(road, 'area') / 2);
const outside = geometryEngine.difference(road, boundary);
assert.ok(outside);
close(measureChangeGeometry(clipped, 'area') + measureChangeGeometry(outside, 'area'), measureChangeGeometry(road, 'area'));
const result = polygonCenterlines(road.rings, { resolution: 0.5 });
assert.equal(result.complete, true);
const centerline = new Polyline({ spatialReference: { wkid: 3857 }, paths: result.paths });
const clippedLine = geometryEngine.intersect(centerline, boundary);
const outsideLine = geometryEngine.difference(centerline, boundary);
close(measureChangeGeometry(centerline, 'len'), 1000);
close(measureChangeGeometry(clippedLine, 'len'), 500);
close(measureChangeGeometry(clippedLine, 'len') + measureChangeGeometry(outsideLine, 'len'), measureChangeGeometry(centerline, 'len'));

// Map selection uses source polygons and IDs; calculated centerlines stay statistical data.
const mapPieces = sourceChangePieces([{ layer: 'sb:2', geom: road }, { layer: 'rd:0', geom: clipped }]);
assert.deepEqual(mapPieces.map((p) => p.layer), ['sb:2', 'rd:0']);
assert.equal(mapPieces[0].geometry, road);
assert.equal(mapPieces[1].geometry, clipped);
assert.ok(mapPieces.every((p) => p.geometry.type === 'polygon'));
assert.throws(() => sourceChangePieces([{ layer: 'rd:0', geom: centerline }]), /source polygons/);
const complete = {
  old: 100, nextCmp: 130, oldComplete: true, nextComplete: true,
  oldSourceComplete: true, nextSourceComplete: true, oldMeasurementAvailable: true, nextMeasurementAvailable: true,
};
const unavailable = { delta: null, percent: null, status: 'unavailable' };
assert.deepEqual(compareChangeQuantity(complete), { delta: 30, percent: 30, status: 'complete' });
assert.deepEqual(compareChangeQuantity({ ...complete, nextCmp: 80 }), { delta: -20, percent: -20, status: 'complete' });
assert.deepEqual(compareChangeQuantity({ ...complete, nextCmp: 100 }), { delta: 0, percent: 0, status: 'complete' });
assert.deepEqual(compareChangeQuantity({ ...complete, old: 0 }), { delta: 130, percent: null, status: 'complete' });
assert.deepEqual(compareChangeQuantity({ ...complete, old: 0, nextCmp: 0 }), { delta: 0, percent: null, status: 'complete' });

// Both displayed measurements remain comparable even when a portion could not be calculated.
assert.deepEqual(compareChangeQuantity({ ...complete, oldComplete: false }), { delta: 30, percent: 30, status: 'partial' });
assert.deepEqual(compareChangeQuantity({ ...complete, nextCmp: 80, nextComplete: false }), { delta: -20, percent: -20, status: 'partial' });
assert.deepEqual(compareChangeQuantity({ ...complete, oldComplete: false, nextComplete: false }), { delta: 30, percent: 30, status: 'partial' });
const partial = changeMeasurementState({ sourceComplete: true, calculationComplete: false, sourceCount: 5, measurementCount: 3 });
assert.deepEqual(partial, { available: true, complete: false });
assert.deepEqual(compareChangeQuantity({ ...complete, nextComplete: partial.complete, nextMeasurementAvailable: partial.available }), { delta: 30, percent: 30, status: 'partial' });

// A missing/unloaded source must never produce a -100% change from an internal numeric zero.
assert.deepEqual(compareChangeQuantity({ ...complete, old: null }), unavailable);
assert.deepEqual(compareChangeQuantity({ ...complete, oldSourceComplete: false }), unavailable);
assert.deepEqual(compareChangeQuantity({ ...complete, nextSourceComplete: false, nextCmp: 0 }), unavailable);
assert.deepEqual(compareChangeQuantity({ ...complete, nextCmp: NaN }), unavailable);
assert.deepEqual(changeMeasurementState({ sourceComplete: false, calculationComplete: true, sourceCount: 0, measurementCount: 0 }), { available: false, complete: false });
assert.deepEqual(changeMeasurementState({ sourceComplete: false, calculationComplete: false, sourceCount: 5, measurementCount: 3 }), { available: false, complete: false });

// Unresolved polygons with no calculated path are unknown, not valid zero measurements.
const unresolved = changeMeasurementState({ sourceComplete: true, calculationComplete: false, sourceCount: 5, measurementCount: 0 });
assert.deepEqual(unresolved, { available: false, complete: false });
assert.deepEqual(compareChangeQuantity({ ...complete, nextCmp: 0, nextComplete: unresolved.complete, nextMeasurementAvailable: unresolved.available }), unavailable);
assert.deepEqual(compareChangeQuantity({ ...complete, old: 0, oldComplete: unresolved.complete, oldMeasurementAvailable: unresolved.available }), unavailable);

// Empty data or a verified empty selected scope retain real zero, even if unrelated geometry failed.
const scopedZero = changeMeasurementState({ sourceComplete: true, calculationComplete: false, sourceCount: 0, measurementCount: 0 });
assert.deepEqual(scopedZero, { available: true, complete: true });
assert.deepEqual(compareChangeQuantity({ ...complete, nextCmp: 0, nextComplete: scopedZero.complete, nextMeasurementAvailable: scopedZero.available }), { delta: -100, percent: -100, status: 'complete' });
assert.deepEqual(changeMeasurementState({ sourceComplete: true, calculationComplete: true, sourceCount: 0, measurementCount: 0 }), { available: true, complete: true });
assert.deepEqual(changeMeasurementState({ sourceComplete: true, calculationComplete: true, sourceCount: 5, measurementCount: 0 }), { available: true, complete: true }, 'A fully calculated centerline can lie outside a scope that touches its road polygon');

// The original supplied road polygons, not unrelated traffic simulation lines, are compared.
const item = CHANGE_ITEMS.find((x) => x.key === 'road');
assert.deepEqual(item.now, ['sb:2']);
assert.deepEqual(item.next, ['rd:0']);
/* 2026-10-14: автозам БҮТНЭЭР харьцуулна; «Сэлбэ 1 хил» нь зөвхөн дотор/гадуур ЗАДАРГАА (`boundary`) */
assert.equal(item.old, 'all');
assert.equal(CHANGE_ITEMS.find((x) => x.key === 'zone').old, 'all', 'All old zones participate in both count and area comparison');

/* 2026-12-08: шинэ эх сурвалж (HET_design_20261208_view_public)-д дугуйн зам, явган зам, ногоон байгууламж байхгүй —
 * харьцуулалтад зөвхөн Автозам ба Бүс үлдэнэ; шинэ гурван давхарга шинэ үйлчилгээг заана. */
assert.deepEqual(CHANGE_ITEMS.map((x) => x.key), ['road', 'zone']);
assert.match(layerUrl(LAYER_BY_ID['rd:0']), /\/HET_design_20261208_view_public\/FeatureServer\/246$/);
assert.match(layerUrl(LAYER_BY_ID['rd:1']), /\/HET_design_20261208_view_public\/FeatureServer\/244$/);
assert.match(layerUrl(LAYER_BY_ID['rd:2']), /\/HET_design_20261208_view_public\/FeatureServer\/245$/);
assert.equal(LAYER_BY_ID['rd:2'].paint.field, 'bus_type');
for (const gone of ['rd:6', 'rd:7', 'rd:8', 'rd:9', 'rd:11', 'rd:12', 'rd:13', 'rd:18']) assert.equal(LAYER_BY_ID[gone], undefined, `${gone} хасагдсан байх ёстой`);
/* Хуучин ЕТ-ийн ногоон (`sb:1`) ба анализын хувилбар (`nogoon`) тусдаа давхарга хэвээр */
assert.ok(PLAN2D_LAYERS.some((layer) => layer.id === 'sb:1' && layer.geom === 'area'));
assert.notEqual(layerUrl(LAYER_BY_ID['sb:1']), layerUrl(LAYER_BY_ID.nogoon));
/* Талбайн харьцуулалт (бүс) — геодезийн талбайгаар; хуучин/шинэ эх полигон хэвээр */
const oldPoly = rect(0, 0, 100, 100);
const nextPoly = rect(0, 0, 80, 100);
const oldPolyArea = measureChangeGeometry(oldPoly, 'area');
const nextPolyArea = measureChangeGeometry(nextPoly, 'area');
const areaChange = compareChangeQuantity({ ...complete, old: oldPolyArea, nextCmp: nextPolyArea });
assert.equal(areaChange.status, 'complete');
close(areaChange.delta, nextPolyArea - oldPolyArea);
close(areaChange.percent, -20);
const polyPieces = sourceChangePieces([{ layer: 'zone', geom: oldPoly }, { layer: 'rd:2', geom: nextPoly }]);
assert.deepEqual(polyPieces.map((piece) => piece.layer), ['zone', 'rd:2']);
assert.equal(polyPieces[0].geometry, oldPoly, 'The old polygon remains available for native old/new map comparison');
const aoi = changeBoxUnion([{ xmin: 0, ymin: 0, xmax: 1000, ymax: 1000 }, null, { xmin: 500, ymin: -200, xmax: 2000, ymax: 800 }]);
assert.deepEqual(aoi, { xmin: 0, ymin: -200, xmax: 2000, ymax: 1000 });
const feats = [{ id: 'in', b: { xmin: 100, ymin: 100, xmax: 200, ymax: 200 } }, { id: 'edge', b: { xmin: 6500, ymin: 0, xmax: 6800, ymax: 10 } },
  { id: 'far', b: { xmin: 4e6, ymin: 4e6, xmax: 4.1e6, ymax: 4.1e6 } }, { id: 'nobox', b: null }];
assert.deepEqual(strayFree(feats, (f) => f.b, aoi, 5000).map((f) => f.id), ['in', 'edge', 'nobox']);
assert.equal(strayFree(feats, (f) => f.b, null, 5000).length, 4, 'хүрээгүй — юу ч хасахгүй');
assert.equal(changeBoxUnion([]), null);
const yAt = (lat) => 6378137 * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
close(strayMargin(5000, yAt(47.9)), 5000 / Math.cos((47.9 * Math.PI) / 180));
close(strayMargin(5000, 0), 5000);
assert.deepEqual(dedupeZoneCodes([{ oid: 12, code: 'X-13' }, { oid: 20, code: 'K-6' }, { oid: 47, code: 'X-13' }, { oid: 5 }, { oid: 6 }]).map((f) => f.oid), [12, 20, 5, 6]);
{
  const source = readFileSync(new URL('./hesegChange.ts', import.meta.url), 'utf8');
  assert.ok(source.includes('subscribeTotals(() => { changeCache = null; });'), 'A layer edit must drop the change comparison, as in hesegNeed and planOverlap');
  const panel = readFileSync(new URL('../components/HesegChange.tsx', import.meta.url), 'utf8');
  assert.ok(!panel.includes('ОНБ'), 'The panel must write the zone name in full');
  assert.ok(panel.includes("tr('Хуучин: Олон нийтийн бүс · шинэ: бүтэн')"), 'The old-side scope note is missing');
}
console.log('hesegChange: complete/partial deltas, missing-versus-zero measurements, centerline statistics, source maps, all zones and new-source layers passed');
