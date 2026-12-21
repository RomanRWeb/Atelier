import * as THREE from "three";
import { buildDeskOutline } from "./outline";
import { TOP_THICKNESS_MM } from "./options";
import { toOutlineInput, type DeskGeometryInput } from "./geometry";

/**
 * Builds the tabletop as an extruded outline. Convex corners may be rounded,
 * concave corners are filled with a quarter circle.
 */
export function createDeskTopGeometry(
  input: DeskGeometryInput,
): THREE.ExtrudeGeometry {
  const outline = buildDeskOutline(toOutlineInput(input));
  const thickness = TOP_THICKNESS_MM / 1000;

  const shape = new THREE.Shape();
  shape.moveTo(outline.start[0], outline.start[1]);

  for (const segment of outline.segments) {
    if (segment.type === "line") {
      shape.lineTo(segment.to[0], segment.to[1]);
    } else {
      shape.absarc(
        segment.center[0],
        segment.center[1],
        segment.radius,
        segment.startAngle,
        segment.endAngle,
        segment.clockwise,
      );
    }
  }
  shape.closePath();

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSize: 0.002,
    bevelThickness: 0.002,
    bevelSegments: 2,
    curveSegments: 24,
  });

  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();

  return geometry;
}
