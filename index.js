import * as THREE from "three";
        import { OrbitControls } from "three/addons/controls/OrbitControls.js";

        // --- GLOBAL SCENE SETUP ---
        const scene = new THREE.Scene();
        scene.fog = new THREE.Fog(0x050505, 10, 60);

        // --- MASTER VIEW SETUP (Left Side) ---
        const masterContainer = document.getElementById('master-view');
        const masterCamera = new THREE.PerspectiveCamera(60, masterContainer.clientWidth / masterContainer.clientHeight, 0.1, 1000);
        masterCamera.position.set(20, 20, 20);
        
        const masterRenderer = new THREE.WebGLRenderer({ antialias: true });
        masterRenderer.setSize(masterContainer.clientWidth, masterContainer.clientHeight);
        masterContainer.appendChild(masterRenderer.domElement);
        
        const controls = new OrbitControls(masterCamera, masterRenderer.domElement);
        controls.enableDamping = true;

        // --- THE SENSOR (The Camera we are visualizing) ---
        const camContainer = document.getElementById('camera-view');
        const frustumCamera = new THREE.PerspectiveCamera(50, camContainer.clientWidth / camContainer.clientHeight, 2, 25);
        // Position the frustum camera in the center of the world, looking forward
        frustumCamera.position.set(0, 0, 15);
        
        // The CameraHelper draws the yellow wireframe pyramid
        const cameraHelper = new THREE.CameraHelper(frustumCamera);
        scene.add(cameraHelper);

        // A visual representation of the camera body
        const camBody = new THREE.Mesh(
            new THREE.BoxGeometry(1, 1, 2), 
            new THREE.MeshBasicMaterial({color: 0xff0055})
        );
        camBody.position.copy(frustumCamera.position);
        scene.add(camBody);

        // --- CAMERA VIEW SETUP (Right Side) ---
        const camRenderer = new THREE.WebGLRenderer({ antialias: true });
        camRenderer.setSize(camContainer.clientWidth, camContainer.clientHeight);
        camContainer.appendChild(camRenderer.domElement);

        // --- POPULATING THE VOID WITH CUBES ---
        const cubes = [];
        const cubeGeo = new THREE.BoxGeometry(1.5, 1.5, 1.5);
        
        // We create a grid of cubes to pass the frustum through
        for (let x = -15; x <= 15; x += 4) {
            for (let z = -20; z <= 20; z += 4) {
                const material = new THREE.MeshStandardMaterial({ 
                    color: 0x333333,
                    wireframe: true // Default state (annihilated / outside pyramid)
                });
                const cube = new THREE.Mesh(cubeGeo, material);
                cube.position.set(x, 0, z);
                scene.add(cube);
                cubes.push(cube);
            }
        }

        // Add some basic light
        const light = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
        scene.add(light);

        // --- THE UI LOGIC (Mutating the Pyramid) ---
        const fovSlider = document.getElementById('fov');
        const nearSlider = document.getElementById('near');
        const farSlider = document.getElementById('far');

        function updateFrustumCamera() {
            frustumCamera.fov = parseFloat(fovSlider.value);
            frustumCamera.near = parseFloat(nearSlider.value);
            frustumCamera.far = parseFloat(farSlider.value);
            
            // CRITICAL: Any time you change fov, near, or far, you MUST call this math function 
            // so the underlying projection matrix recalculates the pyramid shape.
            frustumCamera.updateProjectionMatrix(); 
            cameraHelper.update(); // Update the yellow wireframe visual

            // Update UI text
            document.getElementById('fov-val').innerText = frustumCamera.fov + '°';
            document.getElementById('near-val').innerText = frustumCamera.near;
            document.getElementById('far-val').innerText = frustumCamera.far;
        }

        fovSlider.addEventListener('input', updateFrustumCamera);
        nearSlider.addEventListener('input', updateFrustumCamera);
        farSlider.addEventListener('input', updateFrustumCamera);

        // --- THE RENDER LOOP ---
        const frustum = new THREE.Frustum();
        const projScreenMatrix = new THREE.Matrix4();

        function animate(time) {
            requestAnimationFrame(animate);
            controls.update();

            // Slowly sweep the camera side to side to simulate scanning
            frustumCamera.position.x = Math.sin(time * 0.001) * 10;
            frustumCamera.lookAt(Math.sin(time * 0.001) * 10, 0, -50); // Look forward
            camBody.position.copy(frustumCamera.position);
            camBody.rotation.copy(frustumCamera.rotation);

            // --- THE MATHEMATICAL SIEVE LOGIC ---
            // Here we manually calculate the "glass walls" of the pyramid so we can color the cubes
            frustumCamera.updateMatrixWorld();
            projScreenMatrix.multiplyMatrices(frustumCamera.projectionMatrix, frustumCamera.matrixWorldInverse);
            frustum.setFromProjectionMatrix(projScreenMatrix);

            cubes.forEach(cube => {
                // If the cube's coordinates are inside the pyramid...
                if (frustum.intersectsObject(cube)) {
                    cube.material.color.setHex(0x00ffcc); // Turn Neon Cyan
                    cube.material.wireframe = false;      // Render solid
                } else {
                    cube.material.color.setHex(0x333333); // Turn Dead Grey
                    cube.material.wireframe = true;       // Render hollow
                }
            });

            // 1. Render the Master View (Left side)
            masterRenderer.render(scene, masterCamera);

            // 2. Render the actual Camera View (Right side)
            // Notice how the right side ONLY displays the solid cyan cubes. 
            // The dead grey cubes are completely ignored by this renderer.
            camRenderer.render(scene, frustumCamera);
        }

        animate();

        // Handle Window Resizing gracefully
        window.addEventListener('resize', () => {
            const masterW = masterContainer.clientWidth;
            const masterH = masterContainer.clientHeight;
            masterCamera.aspect = masterW / masterH;
            masterCamera.updateProjectionMatrix();
            masterRenderer.setSize(masterW, masterH);

            const camW = camContainer.clientWidth;
            const camH = camContainer.clientHeight;
            frustumCamera.aspect = camW / camH;
            frustumCamera.updateProjectionMatrix();
            camRenderer.setSize(camW, camH);
        });

        let mediaRecorder;
let recordedChunks = [];

function startRecording() {
    // 1. Get your Three.js canvas element
    const canvas = document.querySelector('canvas') || renderer.domElement;
    
    // 2. Capture the canvas stream at 30 FPS
    const stream = canvas.captureStream(30); 
    
    // 3. Initialize MediaRecorder (VP9 or VP8 container)
    mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'video/webm; codecs=vp9'
    });

    // 4. Collect video data chunks as they become available
    mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
            recordedChunks.push(event.data);
        }
    };

    // 5. Package and download the file when recording stops
    mediaRecorder.onstop = () => {
        const blob = new Blob(recordedChunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        
        // Auto-download the file
        const a = document.createElement('a');
        a.href = url;
        a.download = 'threejs-scene.webm';
        a.click();
        
        // Clean up memory
        URL.revokeObjectURL(url);
        recordedChunks = []; 
    };

    // Start recording
    mediaRecorder.start();
    console.log("Recording started...");
}

function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
        console.log("Recording stopped.");
    }
}


window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'r') startRecording();
    if (e.key.toLowerCase() === 's') stopRecording();
});