import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

let scene, camera, renderer, controls;
let currentModel = null;
let currentHDR = null;
let selectedMesh = null;
let modelParts = [];

function init() {
    const canvas = document.getElementById('canvas');
    const container = document.getElementById('container');

    // Scene
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);
    scene.fog = new THREE.Fog(0x1a1a2e, 10, 50);

    // Camera
    camera = new THREE.PerspectiveCamera(
        75,
        window.innerWidth / window.innerHeight,
        0.1,
        1000
    );
    camera.position.set(5, 5, 5);

    // Renderer
    renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: true
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Controls
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 1;
    controls.maxDistance = 50;
    controls.enableZoom = false; // Disable default zoom to use custom
    
    // Enable pan
    controls.enablePan = true;
    controls.panSpeed = 1.0;
    controls.screenSpacePanning = true;
    controls.rotateSpeed = 1.0;
    
    // Custom zoom with adjustable sensitivity
    const zoomSensitivity = 0.05; // Adjust this (0.01 = very slow, 0.1 = faster)
    canvas.addEventListener('wheel', (event) => {
        event.preventDefault();
        const delta = event.deltaY;
        const direction = delta > 0 ? 1 : -1;
        const distance = camera.position.distanceTo(controls.target);
        const factor = 1 + (direction * zoomSensitivity);
        
        const newPosition = camera.position.clone().sub(controls.target).multiplyScalar(factor).add(controls.target);
        const newDistance = newPosition.distanceTo(controls.target);
        
        if (newDistance >= controls.minDistance && newDistance <= controls.maxDistance) {
            camera.position.copy(newPosition);
        }
    }, { passive: false });

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(10, 10, 5);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    scene.add(directionalLight);

    const backLight = new THREE.DirectionalLight(0xffffff, 0.4);
    backLight.position.set(-10, 5, -10);
    scene.add(backLight);

    // Grid Helper
    const gridHelper = new THREE.GridHelper(20, 20, 0x444444, 0x222222);
    scene.add(gridHelper);

    // Handle window resize
    window.addEventListener('resize', onWindowResize, false);

    // File input handlers
    document.getElementById('fileInput').addEventListener('change', handleFileSelect);
    document.getElementById('hdrInput').addEventListener('change', handleHDRSelect);

    // Color picker
    document.getElementById('colorInput').addEventListener('input', handleColorChange);

    // Mouse click for selecting parts
    canvas.addEventListener('click', onCanvasClick, false);

    // Start animation loop
    animate();
}

function handleFileSelect(event) {
    const file = event.target.files[0];
    if (!file) return;

    const fileURL = URL.createObjectURL(file);
    loadModel(fileURL, file.name);
}

function handleHDRSelect(event) {
    console.log('HDR file selected:', event.target.files);
    const file = event.target.files[0];
    if (!file) {
        console.log('No file selected');
        return;
    }

    console.log('Loading HDR file:', file.name);
    const fileURL = URL.createObjectURL(file);
    loadHDR(fileURL, file.name);
}

function loadModel(url, filename) {
    const loading = document.getElementById('loading');
    loading.style.display = 'block';

    // Remove previous model
    if (currentModel) {
        scene.remove(currentModel);
        currentModel = null;
    }

    const loader = new GLTFLoader();
    
    loader.load(
        url,
        (gltf) => {
            currentModel = gltf.scene;
            scene.add(currentModel);

            // Center and scale the model
            const box = new THREE.Box3().setFromObject(currentModel);
            const center = box.getCenter(new THREE.Vector3());
            const size = box.getSize(new THREE.Vector3());

            const maxDim = Math.max(size.x, size.y, size.z);
            const scale = 4 / maxDim;
            currentModel.scale.multiplyScalar(scale);

            box.setFromObject(currentModel);
            box.getCenter(center);
            currentModel.position.sub(center);

            // Enable shadows and collect parts
            modelParts = [];
            currentModel.traverse((node) => {
                if (node.isMesh) {
                    node.castShadow = true;
                    node.receiveShadow = true;
                    modelParts.push(node);
                }
            });

            // Update parts list
            updatePartsList();

            // Update camera position
            const distance = Math.max(size.x, size.y, size.z) * scale * 1.5;
            camera.position.set(distance, distance, distance);
            camera.lookAt(0, 0, 0);
            controls.target.set(0, 0, 0);
            controls.update();

            // Update info
            document.getElementById('modelInfo').innerHTML = 
                `<strong>Model loaded:</strong><br>${filename}`;
            
            loading.style.display = 'none';
        },
        (progress) => {
            const percent = (progress.loaded / progress.total) * 100;
            loading.textContent = `Loading model... ${Math.round(percent)}%`;
        },
        (error) => {
            console.error('Error loading model:', error);
            loading.textContent = 'Error loading model!';
            setTimeout(() => {
                loading.style.display = 'none';
            }, 2000);
        }
    );
}

function loadHDR(url, filename) {
    console.log('loadHDR called with:', url, filename);
    const loading = document.getElementById('loading');
    loading.style.display = 'block';
    loading.textContent = 'Loading HDR...';

    const loader = new RGBELoader();
    
    loader.load(
        url,
        (texture) => {
            texture.mapping = THREE.EquirectangularReflectionMapping;
            scene.environment = texture;
            scene.background = texture;
            currentHDR = texture;

            // Update info
            const hdrInfo = document.getElementById('hdrInfo');
            if (hdrInfo) {
                hdrInfo.textContent = filename;
            }

            loading.style.display = 'none';
        },
        (progress) => {
            const percent = (progress.loaded / progress.total) * 100;
            loading.textContent = `Loading HDR... ${Math.round(percent)}%`;
        },
        (error) => {
            console.error('Error loading HDR:', error);
            loading.textContent = 'Error loading HDR!';
            setTimeout(() => {
                loading.style.display = 'none';
            }, 2000);
        }
    );
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}

function onCanvasClick(event) {
    if (!currentModel) return;

    const rect = renderer.domElement.getBoundingClientRect();
    const mouse = new THREE.Vector2();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, camera);

    const intersects = raycaster.intersectObject(currentModel, true);

    if (intersects.length > 0) {
        const intersectedMesh = intersects[0].object;
        if (intersectedMesh.isMesh) {
            selectPart(intersectedMesh);
        }
    }
}

function selectPart(mesh) {
    selectedMesh = mesh;
    
    // Show color picker
    document.getElementById('colorPicker').style.display = 'block';
    
    // Update color input to current mesh color
    if (mesh.material.color) {
        const color = '#' + mesh.material.color.getHexString();
        document.getElementById('colorInput').value = color;
    }

    // Highlight selected part in list
    updatePartsList();
}

function updatePartsList() {
    const partsList = document.getElementById('partsList');
    partsList.innerHTML = '';

    if (modelParts.length === 0) {
        partsList.innerHTML = '<p style="color: #666; font-size: 12px;">No parts found</p>';
        return;
    }

    modelParts.forEach((part, index) => {
        const partItem = document.createElement('div');
        partItem.className = 'part-item';
        if (part === selectedMesh) {
            partItem.classList.add('selected');
        }
        
        const partName = part.name || `Part ${index + 1}`;
        partItem.textContent = partName;
        
        partItem.addEventListener('click', () => {
            selectPart(part);
        });
        
        partsList.appendChild(partItem);
    });
}

function handleColorChange(event) {
    if (!selectedMesh) return;

    const color = event.target.value;
    
    // Ensure material is not shared
    if (selectedMesh.material.type === 'MeshStandardMaterial' || 
        selectedMesh.material.type === 'MeshPhysicalMaterial' ||
        selectedMesh.material.type === 'MeshBasicMaterial') {
        
        // Clone material if it's shared
        if (!selectedMesh.material.userData.cloned) {
            selectedMesh.material = selectedMesh.material.clone();
            selectedMesh.material.userData.cloned = true;
        }
        
        selectedMesh.material.color.setStyle(color);
        selectedMesh.material.needsUpdate = true;
    }
}

// Initialize the scene
init();
