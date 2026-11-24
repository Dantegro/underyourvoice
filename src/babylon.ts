// The parts of Babylon the game uses, and nothing else of it: importing from its index takes in all of it, several times over.
// Anything new has to be added here. A feature that only works once its module is loaded goes at the bottom, and quietly
// does nothing without it.
export { Camera } from "@babylonjs/core/Cameras/camera";
export { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
export { BoundingBox } from "@babylonjs/core/Culling/boundingBox";
export { Ray } from "@babylonjs/core/Culling/ray";
export { Constants } from "@babylonjs/core/Engines/constants";
export { Engine } from "@babylonjs/core/Engines/engine";
export { KeyboardEventTypes } from "@babylonjs/core/Events/keyboardEvents";
export { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
export { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
export { PointLight } from "@babylonjs/core/Lights/pointLight";
export { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
export { SpotLight } from "@babylonjs/core/Lights/spotLight";
export { ColorCurves } from "@babylonjs/core/Materials/colorCurves";
export { Effect } from "@babylonjs/core/Materials/effect";
export { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
export { FresnelParameters } from "@babylonjs/core/Materials/fresnelParameters";
export { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
export { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
export { Texture } from "@babylonjs/core/Materials/Textures/texture";
export { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
export { Matrix, Quaternion, Vector2, Vector3, Vector4 } from "@babylonjs/core/Maths/math.vector";
export { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
export { Mesh } from "@babylonjs/core/Meshes/mesh";
export { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
export { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
export { TransformNode } from "@babylonjs/core/Meshes/transformNode";
export { Observable } from "@babylonjs/core/Misc/observable";
export { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
export { PostProcess } from "@babylonjs/core/PostProcesses/postProcess";
export { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline";
export { SSAO2RenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline";
export { Scene } from "@babylonjs/core/scene";

import "@babylonjs/core/Collisions/collisionCoordinator";
import "@babylonjs/core/Engines/Extensions/engine.dynamicTexture";
import "@babylonjs/core/Engines/Extensions/engine.multiRender";
import "@babylonjs/core/Engines/Extensions/engine.renderTarget";
import "@babylonjs/core/Engines/Extensions/engine.renderTargetCube";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import "@babylonjs/core/Meshes/instancedMesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import "@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent";
import "@babylonjs/core/Rendering/depthRendererSceneComponent";
import "@babylonjs/core/Rendering/geometryBufferRendererSceneComponent";
import "@babylonjs/core/Rendering/prePassRendererSceneComponent";
import "@babylonjs/core/Shaders/default.fragment";
