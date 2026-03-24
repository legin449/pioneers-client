/**
 * Sound Editor module for trimming, volume adjustment, and preview.
 */

let editorModal = null;
let audioContext = null;
let audioBuffer = null;
let audioSource = null;
let gainNode = null;
let isPlaying = false;
let currentFile = null;
let onConfirmCallback = null;

// Editor state
let trimStart = 0;
let trimEnd = 0;
let volume = 1;
let duration = 0;

/**
 * Creates the sound editor modal element.
 * @returns {HTMLElement}
 */
function createEditorModal() {
    const modal = document.createElement('div');
    modal.className = 'sound-editor-modal hidden';
    modal.id = 'sound-editor-modal';
    modal.innerHTML = `
        <div class="sound-editor-content">
            <div class="sound-editor-header">
                <h3>Edit Sound</h3>
                <button class="sound-editor-close" id="sound-editor-close" type="button">×</button>
            </div>
            <div class="sound-editor-body">
                <div class="sound-editor-preview">
                    <div class="sound-editor-waveform" id="sound-editor-waveform">
                        <canvas id="sound-editor-canvas"></canvas>
                        <div class="sound-editor-selection" id="sound-editor-selection"></div>
                    </div>
                    <div class="sound-editor-time-info">
                        <span id="sound-editor-current-time">0:00</span>
                        <span id="sound-editor-duration">0:00</span>
                    </div>
                </div>
                
                <div class="sound-editor-controls">
                    <div class="sound-editor-playback">
                        <button class="sound-editor-btn sound-editor-play-btn" id="sound-editor-play-btn" type="button">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M8 5V19L19 12L8 5Z" fill="currentColor"/>
                            </svg>
                        </button>
                        <button class="sound-editor-btn sound-editor-stop-btn" id="sound-editor-stop-btn" type="button">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <rect x="6" y="6" width="12" height="12" fill="currentColor"/>
                            </svg>
                        </button>
                    </div>
                    
                    <div class="sound-editor-trim">
                        <label>Start:</label>
                        <input type="range" id="sound-editor-trim-start" min="0" max="100" value="0" step="0.1" />
                        <span id="sound-editor-trim-start-value">0:00</span>
                    </div>
                    
                    <div class="sound-editor-trim">
                        <label>End:</label>
                        <input type="range" id="sound-editor-trim-end" min="0" max="100" value="100" step="0.1" />
                        <span id="sound-editor-trim-end-value">0:00</span>
                    </div>
                    
                    <div class="sound-editor-volume">
                        <label>Volume:</label>
                        <input type="range" id="sound-editor-volume" min="0" max="200" value="100" />
                        <span id="sound-editor-volume-value">100%</span>
                    </div>
                </div>
                
                <div class="sound-editor-name">
                    <input type="text" id="sound-editor-name" placeholder="Sound name" />
                </div>
            </div>
            
            <div class="sound-editor-footer">
                <div class="sound-editor-upload-status hidden" id="sound-editor-upload-status">
                    <div class="sound-editor-progress-bar">
                        <div class="sound-editor-progress-fill" id="sound-editor-progress-fill"></div>
                    </div>
                    <span id="sound-editor-progress-text">Uploading... 0%</span>
                </div>
                <button class="sound-editor-btn sound-editor-cancel" id="sound-editor-cancel" type="button">Cancel</button>
                <button class="sound-editor-btn sound-editor-confirm" id="sound-editor-confirm" type="button">Upload</button>
            </div>
        </div>
    `;
    return modal;
}

/**
 * Gets or creates the editor modal.
 * @returns {HTMLElement}
 */
function getEditorModal() {
    if (!editorModal) {
        editorModal = createEditorModal();
        document.body.appendChild(editorModal);
        setupEditorEvents();
    }
    return editorModal;
}

/**
 * Formats seconds to m:ss.ms format with milliseconds.
 * @param {number} seconds 
 * @returns {string}
 */
function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 100);
    return `${mins}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
}

/**
 * Gets or creates audio context.
 * @returns {AudioContext}
 */
function getAudioContext() {
    if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    return audioContext;
}

/**
 * Decodes audio file to audio buffer.
 * @param {File} file 
 * @returns {Promise<AudioBuffer>}
 */
async function decodeAudioFile(file) {
    const ctx = getAudioContext();
    const arrayBuffer = await file.arrayBuffer();
    return ctx.decodeAudioData(arrayBuffer);
}

/**
 * Draws the waveform on canvas.
 */
function drawWaveform() {
    const modal = getEditorModal();
    const canvas = modal.querySelector('#sound-editor-canvas');
    const container = modal.querySelector('#sound-editor-waveform');
    
    if (!audioBuffer) return;
    
    const width = container.clientWidth;
    const height = container.clientHeight;
    canvas.width = width;
    canvas.height = height;
    
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    
    const data = audioBuffer.getChannelData(0);
    const step = Math.ceil(data.length / width);
    const amp = height / 2;
    
    ctx.fillStyle = '#4a9eff';
    ctx.beginPath();
    ctx.moveTo(0, amp);
    
    for (let i = 0; i < width; i++) {
        let min = 1.0;
        let max = -1.0;
        for (let j = 0; j < step; j++) {
            const datum = data[(i * step) + j];
            if (datum < min) min = datum;
            if (datum > max) max = datum;
        }
        ctx.lineTo(i, (1 + min) * amp);
    }
    
    ctx.lineTo(width, amp);
    ctx.moveTo(0, amp);
    
    for (let i = 0; i < width; i++) {
        let min = 1.0;
        let max = -1.0;
        for (let j = 0; j < step; j++) {
            const datum = data[(i * step) + j];
            if (datum < min) min = datum;
            if (datum > max) max = datum;
        }
        ctx.lineTo(i, (1 + max) * amp);
    }
    
    ctx.lineTo(width, amp);
    ctx.closePath();
    ctx.fill();
    
    updateSelection();
}

/**
 * Updates the trim selection visual.
 */
function updateSelection() {
    const modal = getEditorModal();
    const selection = modal.querySelector('#sound-editor-selection');
    const container = modal.querySelector('#sound-editor-waveform');
    
    const startPercent = (trimStart / duration) * 100;
    const endPercent = (trimEnd / duration) * 100;
    
    selection.style.left = `${startPercent}%`;
    selection.style.width = `${endPercent - startPercent}%`;
}

/**
 * Updates time displays.
 */
function updateTimeDisplays() {
    const modal = getEditorModal();
    
    modal.querySelector('#sound-editor-duration').textContent = formatTime(duration);
    modal.querySelector('#sound-editor-trim-start-value').textContent = formatTime(trimStart);
    modal.querySelector('#sound-editor-trim-end-value').textContent = formatTime(trimEnd);
}

/**
 * Stops playback.
 */
function stopPlayback() {
    if (audioSource) {
        audioSource.stop();
        audioSource.disconnect();
        audioSource = null;
    }
    isPlaying = false;
    updatePlayButton();
}

/**
 * Updates the play button icon.
 */
function updatePlayButton() {
    const modal = getEditorModal();
    const btn = modal.querySelector('#sound-editor-play-btn');
    
    if (isPlaying) {
        btn.innerHTML = `
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="6" y="4" width="4" height="16" fill="currentColor"/>
                <rect x="14" y="4" width="4" height="16" fill="currentColor"/>
            </svg>
        `;
    } else {
        btn.innerHTML = `
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M8 5V19L19 12L8 5Z" fill="currentColor"/>
            </svg>
        `;
    }
}

/**
 * Plays the selected portion of audio.
 */
async function playSelected() {
    if (!audioBuffer) {
        return;
    }
    
    // Stop any existing playback
    stopPlayback();
    
    const ctx = getAudioContext();
    audioSource = ctx.createBufferSource();
    gainNode = ctx.createGain();
    
    // Create a new buffer with trimmed audio (without volume adjustment)
    const sampleRate = audioBuffer.sampleRate;
    const startSample = Math.floor(trimStart * sampleRate);
    const endSample = Math.floor(trimEnd * sampleRate);
    const trimmedLength = endSample - startSample;
    
    const trimmedBuffer = ctx.createBuffer(
        audioBuffer.numberOfChannels,
        trimmedLength,
        sampleRate
    );
    
    for (let channel = 0; channel < audioBuffer.numberOfChannels; channel++) {
        const channelData = audioBuffer.getChannelData(channel);
        const trimmedData = trimmedBuffer.getChannelData(channel);
        for (let i = 0; i < trimmedLength; i++) {
            trimmedData[i] = channelData[startSample + i];
        }
    }
    
    audioSource.buffer = trimmedBuffer;
    
    // Set initial volume
    gainNode.gain.setValueAtTime(volume, ctx.currentTime);
    
    // Connect: source -> gainNode -> destination
    audioSource.connect(gainNode);
    gainNode.connect(ctx.destination);
    
    audioSource.start();
    isPlaying = true;
    updatePlayButton();
    
    audioSource.onended = () => {
        isPlaying = false;
        audioSource = null;
        gainNode = null;
        updatePlayButton();
    };
}

/**
 * Sets up editor event handlers.
 */
function setupEditorEvents() {
    const modal = getEditorModal();
    
    // Close buttons
    modal.querySelector('#sound-editor-close').addEventListener('click', closeEditor);
    modal.querySelector('#sound-editor-cancel').addEventListener('click', closeEditor);
    
    // Playback controls
    modal.querySelector('#sound-editor-play-btn').addEventListener('click', playSelected);
    modal.querySelector('#sound-editor-stop-btn').addEventListener('click', stopPlayback);
    
    // Trim controls
    const trimStartInput = modal.querySelector('#sound-editor-trim-start');
    const trimEndInput = modal.querySelector('#sound-editor-trim-end');
    const volumeInput = modal.querySelector('#sound-editor-volume');
    
    trimStartInput.addEventListener('input', (e) => {
        const percent = parseFloat(e.target.value);
        trimStart = (percent / 100) * duration;
        if (trimStart >= trimEnd) {
            trimStart = trimEnd - 0.1;
            e.target.value = (trimStart / duration) * 100;
        }
        updateTimeDisplays();
        updateSelection();
    });
    
    trimEndInput.addEventListener('input', (e) => {
        const percent = parseFloat(e.target.value);
        trimEnd = (percent / 100) * duration;
        if (trimEnd <= trimStart) {
            trimEnd = trimStart + 0.1;
            e.target.value = (trimEnd / duration) * 100;
        }
        updateTimeDisplays();
        updateSelection();
    });
    
    volumeInput.addEventListener('input', (e) => {
        volume = parseInt(e.target.value) / 100;
        modal.querySelector('#sound-editor-volume-value').textContent = `${e.target.value}%`;
        // Apply volume in real-time if playing
        if (gainNode) {
            gainNode.gain.setValueAtTime(volume, getAudioContext().currentTime);
        }
    });
    
    // Confirm upload
    modal.querySelector('#sound-editor-confirm').addEventListener('click', async () => {
        const nameInput = modal.querySelector('#sound-editor-name');
        const name = nameInput.value.trim();
        
        if (!name) {
            nameInput.focus();
            return;
        }
        
        await confirmUpload(name);
    });
    
    // Handle escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !editorModal.classList.contains('hidden')) {
            closeEditor();
        }
    });
    
    // Handle resize
    window.addEventListener('resize', () => {
        if (!editorModal.classList.contains('hidden')) {
            drawWaveform();
        }
    });
}

/**
 * Confirms and processes the upload.
 * @param {string} name - Sound name
 */
async function confirmUpload(name) {
    if (!currentFile || !audioBuffer || !onConfirmCallback) return;
    
    const modal = getEditorModal();
    const statusEl = modal.querySelector('#sound-editor-upload-status');
    const progressFill = modal.querySelector('#sound-editor-progress-fill');
    const progressText = modal.querySelector('#sound-editor-progress-text');
    
    statusEl.classList.remove('hidden');
    
    try {
        // Create trimmed audio blob
        const trimmedBlob = await createTrimmedAudioBlob();
        
        progressText.textContent = 'Uploading... 0%';
        progressFill.style.width = '0%';
        
        await onConfirmCallback(trimmedBlob, name, (progress) => {
            progressFill.style.width = `${progress}%`;
            progressText.textContent = `Uploading... ${progress}%`;
        });
        
        statusEl.classList.add('hidden');
        closeEditor();
    } catch (error) {
        console.error('Upload failed:', error);
        progressText.textContent = 'Upload failed';
        progressFill.style.background = '#ff4444';
    }
}

/**
 * Creates a trimmed audio blob with volume adjustment.
 * @returns {Promise<Blob>}
 */
async function createTrimmedAudioBlob() {
    const ctx = getAudioContext();
    const sampleRate = audioBuffer.sampleRate;
    const startSample = Math.floor(trimStart * sampleRate);
    const endSample = Math.floor(trimEnd * sampleRate);
    const trimmedLength = endSample - startSample;
    
    // Create offline context for rendering
    const offlineCtx = new OfflineAudioContext(
        audioBuffer.numberOfChannels,
        trimmedLength,
        sampleRate
    );
    
    // Create buffer source with trimmed audio
    const source = offlineCtx.createBufferSource();
    const trimmedBuffer = offlineCtx.createBuffer(
        audioBuffer.numberOfChannels,
        trimmedLength,
        sampleRate
    );
    
    for (let channel = 0; channel < audioBuffer.numberOfChannels; channel++) {
        const channelData = audioBuffer.getChannelData(channel);
        const trimmedData = trimmedBuffer.getChannelData(channel);
        for (let i = 0; i < trimmedLength; i++) {
            trimmedData[i] = channelData[startSample + i] * volume;
        }
    }
    
    source.buffer = trimmedBuffer;
    source.connect(offlineCtx.destination);
    source.start();
    
    const renderedBuffer = await offlineCtx.startRendering();
    
    // Convert to WAV
    const wav = audioBufferToWav(renderedBuffer);
    return new Blob([wav], { type: 'audio/wav' });
}

/**
 * Converts AudioBuffer to WAV format.
 * @param {AudioBuffer} buffer 
 * @returns {ArrayBuffer}
 */
function audioBufferToWav(buffer) {
    const numChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const format = 1; // PCM
    const bitDepth = 16;
    
    const bytesPerSample = bitDepth / 8;
    const blockAlign = numChannels * bytesPerSample;
    
    const dataLength = buffer.length * blockAlign;
    const bufferLength = 44 + dataLength;
    
    const arrayBuffer = new ArrayBuffer(bufferLength);
    const view = new DataView(arrayBuffer);
    
    // WAV header
    writeString(view, 0, 'RIFF');
    view.setUint32(4, bufferLength - 8, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, format, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitDepth, true);
    writeString(view, 36, 'data');
    view.setUint32(40, dataLength, true);
    
    // Audio data
    const channels = [];
    for (let i = 0; i < numChannels; i++) {
        channels.push(buffer.getChannelData(i));
    }
    
    let offset = 44;
    for (let i = 0; i < buffer.length; i++) {
        for (let channel = 0; channel < numChannels; channel++) {
            const sample = Math.max(-1, Math.min(1, channels[channel][i]));
            const intSample = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
            view.setInt16(offset, intSample, true);
            offset += 2;
        }
    }
    
    return arrayBuffer;
}

/**
 * Writes a string to DataView.
 * @param {DataView} view 
 * @param {number} offset 
 * @param {string} string 
 */
function writeString(view, offset, string) {
    for (let i = 0; i < string.length; i++) {
        view.setUint8(offset + i, string.charCodeAt(i));
    }
}

/**
 * Opens the sound editor with the given file.
 * @param {File} file - Audio file
 * @param {string} defaultName - Default sound name
 * @param {Function} onConfirm - Callback when confirmed (blob, name, onProgress) => Promise<void>
 */
export async function openSoundEditor(file, defaultName, onConfirm) {
    currentFile = file;
    onConfirmCallback = onConfirm;
    
    const modal = getEditorModal();
    const statusEl = modal.querySelector('#sound-editor-upload-status');
    statusEl.classList.add('hidden');
    
    // Reset state
    trimStart = 0;
    trimEnd = 0;
    volume = 1;
    duration = 0;
    
    // Set default name
    modal.querySelector('#sound-editor-name').value = defaultName || '';
    
    // Show modal
    modal.classList.remove('hidden');
    
    // Decode audio
    try {
        audioBuffer = await decodeAudioFile(file);
        duration = audioBuffer.duration;
        trimEnd = duration;
        
        // Setup trim sliders
        const trimStartInput = modal.querySelector('#sound-editor-trim-start');
        const trimEndInput = modal.querySelector('#sound-editor-trim-end');
        
        trimStartInput.min = 0;
        trimStartInput.max = 100;
        trimStartInput.value = 0;
        
        trimEndInput.min = 0;
        trimEndInput.max = 100;
        trimEndInput.value = 100;
        
        const volumeInput = modal.querySelector('#sound-editor-volume');
        volumeInput.value = 100;
        modal.querySelector('#sound-editor-volume-value').textContent = '100%';
        
        updateTimeDisplays();
        
        // Draw waveform after modal is visible
        requestAnimationFrame(() => {
            drawWaveform();
        });
    } catch (error) {
        console.error('Failed to decode audio:', error);
        alert('Failed to load audio file. Please try another file.');
        closeEditor();
    }
}

/**
 * Closes the editor.
 */
export function closeEditor() {
    stopPlayback();
    
    const modal = getEditorModal();
    modal.classList.add('hidden');
    
    currentFile = null;
    audioBuffer = null;
    onConfirmCallback = null;
    trimStart = 0;
    trimEnd = 0;
    volume = 1;
    duration = 0;
}

/**
 * Checks if editor is open.
 * @returns {boolean}
 */
export function isEditorOpen() {
    const modal = getEditorModal();
    return !modal.classList.contains('hidden');
}