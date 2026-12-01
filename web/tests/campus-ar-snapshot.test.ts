import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { captureCampusGeometry } from '../src/lib/campus-ar-snapshot.ts';

test('snapshot copies world transforms, expands instances, excludes invisible meshes and rests on the ground', () => {
  const root = new THREE.Group(); root.position.set(4, 0, 5);
  const material = new THREE.MeshStandardMaterial({color: 0xff0000});
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 2, 1), material, 2);
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 1, 0));
  mesh.setMatrixAt(1, new THREE.Matrix4().makeTranslation(3, 1, 0));
  root.add(mesh);
  const hidden = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 100), material); hidden.visible = false; root.add(hidden);
  const {scene, stats} = captureCampusGeometry(root);
  assert.equal(stats.instances, 2);
  assert.equal(stats.triangles, 24);
  const bounds = new THREE.Box3().setFromObject(scene);
  assert.ok(Math.abs(bounds.min.y) < 1e-6);
  assert.ok(Math.abs(bounds.max.x - bounds.min.x - 0.78) < 1e-6);
  assert.equal(mesh.count, 2);
  assert.equal(root.position.x, 4);
});

test('snapshot refuses geometry beyond the explicit triangle budget', () => {
  const root = new THREE.Group(); root.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
  assert.throws(() => captureCampusGeometry(root, 10), /triangle budget/);
});

test('snapshot keeps visible groups of a mixed material slab but not its invisible top', () => {
  const root=new THREE.Group();
  const side=new THREE.MeshStandardMaterial({color:0x886644});
  const top=new THREE.MeshBasicMaterial({visible:false});
  root.add(new THREE.Mesh(new THREE.BoxGeometry(4,2,4),[side,side,top,side,side,side]));
  const {scene}=captureCampusGeometry(root);
  let faces=0;
  scene.traverse(object=>{if(object instanceof THREE.Mesh)faces+=(object.geometry.index?.count??object.geometry.getAttribute('position').count)/3;});
  assert.equal(faces,10);
  assert.equal(top.visible,false);
});
