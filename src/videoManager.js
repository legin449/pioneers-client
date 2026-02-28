// videoManager.js

class VideoStreamManager {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.streams = new Map(); // хранит пары streamId -> video элемент
        this.videoElements = new Map(); // хранит пары streamId -> video элемент для быстрого доступа
    }

    /**
     * Добавляет MediaStream в контейнер
     * @param {MediaStream} stream - медиапоток
     * @param {string} streamId - уникальный идентификатор потока
     * @param {Object} options - дополнительные опции
     */
    addStream(stream, streamId, options = {}) {
        // Проверяем, существует ли уже видео для этого потока
        if (this.videoElements.has(streamId)) {
            console.warn(`Stream with id ${streamId} already exists. Use updateStream or removeStream first.`);
            return null;
        }

        // Создаем новый видео элемент
        const videoElement = document.createElement('video');
        videoElement.id = `stream-${streamId}`;
        videoElement.className = 'resizable-container';
        videoElement.autoplay = true;
        videoElement.playsInline = true;
        
        // Применяем опции
        if (options.muted) videoElement.muted = true;
        if (options.controls) videoElement.controls = true;
        
        // Подключаем поток к видео элементу
        videoElement.srcObject = stream;
        
        // Добавляем в контейнер
        this.container.appendChild(videoElement);
        
        // Сохраняем в Map
        this.videoElements.set(streamId, videoElement);
        this.streams.set(streamId, stream);
        
        // Запускаем воспроизведение
        videoElement.play().catch(e => console.warn('Autoplay failed:', e));
        
        // Обновляем CSS grid в зависимости от количества потоков
        this.updateGridLayout();
        
        return videoElement;
    }

    /**
     * Обновляет существующий поток
     * @param {string} streamId 
     * @param {MediaStream} newStream 
     */
    updateStream(streamId, newStream) {
        const videoElement = this.videoElements.get(streamId);
        if (!videoElement) {
            console.warn(`Stream with id ${streamId} not found`);
            return false;
        }
        
        // Очищаем старый поток
        const oldStream = videoElement.srcObject;
        if (oldStream) {
            oldStream.getTracks().forEach(track => track.stop());
        }
        
        // Устанавливаем новый поток
        videoElement.srcObject = newStream;
        this.streams.set(streamId, newStream);
        
        return true;
    }

    /**
     * Удаляет поток из контейнера
     * @param {string} streamId 
     */
    removeStream(streamId) {
        const videoElement = this.videoElements.get(streamId);
        if (!videoElement) return false;
        
        // Останавливаем все треки
        const stream = this.streams.get(streamId);
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }
        
        // Очищаем srcObject
        videoElement.srcObject = null;
        
        // Удаляем из DOM
        videoElement.remove();
        
        // Удаляем из Map
        this.videoElements.delete(streamId);
        this.streams.delete(streamId);
        
        // Обновляем layout
        this.updateGridLayout();
        
        return true;
    }

    /**
     * Удаляет все потоки
     */
    removeAllStreams() {
        // Копируем ключи, так как оригинальная коллекция будет изменяться
        const streamIds = Array.from(this.videoElements.keys());
        streamIds.forEach(id => this.removeStream(id));
    }

    /**
     * Обновляет grid layout в зависимости от количества потоков
     */
    updateGridLayout() {
        const count = this.videoElements.size;
        
        if (count === 0) {
            this.container.style.display = 'none';
            return;
        }
        
        this.container.style.display = 'grid';
        
        // Настраиваем grid в зависимости от количества видео
        if (count === 1) {
            this.container.style.gridTemplateColumns = '1fr';
            this.container.style.gridTemplateRows = '1fr';
        } else if (count === 2) {
            this.container.style.gridTemplateColumns = '1fr 1fr';
            this.container.style.gridTemplateRows = '1fr';
        } else if (count <= 4) {
            this.container.style.gridTemplateColumns = '1fr 1fr';
            this.container.style.gridTemplateRows = '1fr 1fr';
        } else if (count <= 6) {
            this.container.style.gridTemplateColumns = 'repeat(3, 1fr)';
            this.container.style.gridTemplateRows = 'repeat(2, 1fr)';
        } else {
            this.container.style.gridTemplateColumns = 'repeat(4, 1fr)';
            this.container.style.gridTemplateRows = 'auto';
        }
    }

    /**
     * Получает видео элемент по ID потока
     * @param {string} streamId 
     */
    getVideoElement(streamId) {
        return this.videoElements.get(streamId);
    }

    /**
     * Получает все видео элементы
     */
    getAllVideoElements() {
        return Array.from(this.videoElements.values());
    }

    /**
     * Получает все потоки
     */
    getAllStreams() {
        return Array.from(this.streams.values());
    }

    /**
     * Проверяет наличие потока
     * @param {string} streamId 
     */
    hasStream(streamId) {
        return this.videoElements.has(streamId);
    }

    /**
     * Получает количество потоков
     */
    getStreamCount() {
        return this.videoElements.size;
    }
}

// Пример использования с WebRTC
class WebRTCVideoManager {
    constructor(videoManager) {
        this.videoManager = videoManager;
        this.peerConnections = new Map(); // peerId -> RTCPeerConnection
    }

    /**
     * Создает новое peer соединение
     * @param {string} peerId 
     * @param {RTCConfiguration} config 
     */
    createPeerConnection(peerId, config = {}) {
        if (this.peerConnections.has(peerId)) {
            return this.peerConnections.get(peerId);
        }

        const pc = new RTCPeerConnection(config);
        
        // Обработка входящих треков
        pc.ontrack = (event) => {
            const stream = event.streams[0];
            const streamId = stream.id || `remote-${peerId}-${Date.now()}`;
            
            // Добавляем поток в контейнер
            this.videoManager.addStream(stream, streamId, {
                muted: false,
                controls: true
            });
        };

        this.peerConnections.set(peerId, pc);
        return pc;
    }

    /**
     * Добавляет локальный поток и рассылает его всем пирам
     * @param {MediaStream} localStream 
     * @param {string} localStreamId 
     */
    addLocalStream(localStream, localStreamId = 'local') {
        // Показываем локальный поток
        this.videoManager.addStream(localStream, localStreamId, {
            muted: true, // Локальный поток обычно muted чтобы не было эха
            controls: false
        });

        // Добавляем треки во все peer соединения
        this.peerConnections.forEach((pc) => {
            localStream.getTracks().forEach(track => {
                pc.addTrack(track, localStream);
            });
        });
    }

    /**
     * Закрывает peer соединение
     * @param {string} peerId 
     */
    closePeerConnection(peerId) {
        const pc = this.peerConnections.get(peerId);
        if (pc) {
            pc.close();
            this.peerConnections.delete(peerId);
            
            // Удаляем все потоки от этого пира
            this.videoManager.getAllVideoElements().forEach(video => {
                if (video.id.includes(peerId)) {
                    const streamId = video.id.replace('stream-', '');
                    this.videoManager.removeStream(streamId);
                }
            });
        }
    }

    /**
     * Закрывает все соединения
     */
    closeAllConnections() {
        this.peerConnections.forEach((pc) => pc.close());
        this.peerConnections.clear();
        this.videoManager.removeAllStreams();
    }
}

// Экспортируем для использования в других файлах
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { VideoStreamManager, WebRTCVideoManager };
}