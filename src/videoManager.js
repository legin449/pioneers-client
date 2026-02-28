// videoManager.js (добавьте этот класс или дополните существующий VideoStreamManager)

class VideoStreamManager {
    constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.streams = new Map();
    this.videoElements = new Map();
    this.layoutMode = 'grid';
    this.mainVideoId = null;
    this.videoClickHandler = this.handleVideoClick.bind(this);
    
    // Добавляем обработчик изменения размера окна
    window.addEventListener('resize', this.handleResize.bind(this));
    }

    destroy() {
    window.removeEventListener('resize', this.handleResize.bind(this));
    this.removeAllStreams();
    }
    
    handleResize() {
    if (this.layoutMode === 'pip' && this.mainVideoId) {
        const thumbnailsContainer = this.container.querySelector('.thumbnails-container');
        if (thumbnailsContainer) {
            const thumbnails = thumbnailsContainer.children;
            const thumbnailCount = thumbnails.length;
            
            if (thumbnailCount > 0) {
                const containerWidth = thumbnailsContainer.offsetWidth;
                const gap = 8;
                const gapsWidth = (thumbnailCount - 1) * gap;
                
                // Рассчитываем оптимальный размер
                let optimalWidth = Math.min(
                    200,
                    (containerWidth - gapsWidth) / Math.min(thumbnailCount, 4)
                );
                
                // Обновляем размеры
                Array.from(thumbnails).forEach(wrapper => {
                    wrapper.style.width = `${optimalWidth}px`;
                    wrapper.style.height = `${optimalWidth / (16/9)}px`;
                });
            }
        }
    }
    }
    /**
     * Добавляет MediaStream в контейнер
     * @param {MediaStream} stream - медиапоток
     * @param {string} streamId - уникальный идентификатор потока
     * @param {Object} options - дополнительные опции
     */
    addStream(stream, streamId, options = {}) {
        if (this.videoElements.has(streamId)) {
            console.warn(`Stream with id ${streamId} already exists. Use updateStream or removeStream first.`);
            return null;
        }

        const videoElement = document.createElement('video');
        videoElement.id = `stream-${streamId}`;
        videoElement.className = 'resizable-container';
        videoElement.autoplay = true;
        videoElement.playsInline = true;
        
        if (options.muted) videoElement.muted = true;
        if (options.controls) videoElement.controls = true;
        
        videoElement.srcObject = stream;
        
        // Добавляем обработчик клика для переключения режима отображения
        videoElement.addEventListener('click', this.videoClickHandler);
        
        this.container.appendChild(videoElement);
        
        this.videoElements.set(streamId, videoElement);
        this.streams.set(streamId, stream);
        
        videoElement.play().catch(e => console.warn('Autoplay failed:', e));
        
        this.updateGridLayout();
        
        return videoElement;
    }

    /**
     * Обработчик клика по видео
     */
    handleVideoClick(event) {
        const videoElement = event.currentTarget;
        const streamId = videoElement.id.replace('stream-', '');
        
        // Если это основное видео в режиме PIP и кликнули на него - возвращаем сетку
        if (this.layoutMode === 'pip' && this.mainVideoId === streamId) {
            this.exitPipMode();
        } 
        // Иначе переключаемся в режим PIP с этим видео как основным
        else {
            this.enterPipMode(streamId);
        }
    }

    /**
     * Переключение в режим с основным видео
     * @param {string} mainStreamId - ID потока, который станет основным
     */
    /**
 * Переключение в режим с основным видео
 * @param {string} mainStreamId - ID потока, который станет основным
 */
/**
 * Переключение в режим с основным видео
 * @param {string} mainStreamId - ID потока, который станет основным
 */
/**
 * Переключение в режим с основным видео
 * @param {string} mainStreamId - ID потока, который станет основным
 */
enterPipMode(mainStreamId) {
    if (!this.videoElements.has(mainStreamId)) {
        console.warn(`Stream ${mainStreamId} not found`);
        return;
    }

    this.layoutMode = 'pip';
    this.mainVideoId = mainStreamId;
    
    // Получаем все видео элементы
    const allVideos = Array.from(this.videoElements.values());
    const thumbnailCount = allVideos.length - 1;
    
    // Очищаем контейнер
    while (this.container.firstChild) {
        this.container.removeChild(this.container.firstChild);
    }
    
    // Настраиваем основной контейнер
    this.container.style.display = 'flex';
    this.container.style.flexDirection = 'column';
    this.container.style.gap = '10px';
    this.container.style.height = '100%';
    this.container.style.padding = '5px';
    
    // Создаем контейнер для основного видео
    const mainVideoContainer = document.createElement('div');
    mainVideoContainer.className = 'main-video-container';
    mainVideoContainer.style.width = '100%';
    mainVideoContainer.style.display = 'flex';
    mainVideoContainer.style.justifyContent = 'center';
    mainVideoContainer.style.alignItems = 'center';
    mainVideoContainer.style.backgroundColor = '#2a2f45';
    
    // Высота основного контейнера зависит от наличия миниатюр
    if (thumbnailCount > 0) {
        mainVideoContainer.style.height = 'calc(70% - 5px)';
    } else {
        mainVideoContainer.style.height = '100%';
    }
    
    // Создаем контейнер для миниатюр
    let thumbnailsContainer = null;
    if (thumbnailCount > 0) {
        thumbnailsContainer = document.createElement('div');
        thumbnailsContainer.className = 'thumbnails-container';
        thumbnailsContainer.style.width = '100%';
        thumbnailsContainer.style.height = 'calc(30% - 5px)';
        thumbnailsContainer.style.display = 'flex';
        thumbnailsContainer.style.flexDirection = 'column';
        thumbnailsContainer.style.justifyContent = 'center';
        thumbnailsContainer.style.alignItems = 'center';
        thumbnailsContainer.style.backgroundColor = 'rgba(0, 0, 0, 0.2)';
        thumbnailsContainer.style.borderRadius = '8px';
        thumbnailsContainer.style.overflow = 'hidden';
        thumbnailsContainer.style.padding = '10px';
        
        // Внутренний контейнер для ряда миниатюр
        const thumbnailsRow = document.createElement('div');
        thumbnailsRow.className = 'thumbnails-row';
        thumbnailsRow.style.display = 'flex';
        thumbnailsRow.style.flexDirection = 'row';
        thumbnailsRow.style.flexWrap = 'wrap';
        thumbnailsRow.style.justifyContent = 'center';
        thumbnailsRow.style.alignItems = 'center';
        thumbnailsRow.style.gap = '12px';
        thumbnailsRow.style.width = '100%';
        thumbnailsRow.style.maxWidth = '100%';
        
        // Добавляем видео в контейнер миниатюр
        allVideos.forEach(video => {
            const streamId = video.id.replace('stream-', '');
            
            // Сбрасываем предыдущие стили
            video.style.width = '';
            video.style.height = '';
            video.style.objectFit = '';
            video.style.maxWidth = '';
            video.style.maxHeight = '';
            video.style.position = 'relative';
            
            if (streamId === mainStreamId) {
                // Основное видео
                video.style.maxWidth = '100%';
                video.style.maxHeight = '100%';
                video.style.width = 'auto';
                video.style.height = 'auto';
                video.style.objectFit = 'contain';
                mainVideoContainer.appendChild(video);
            } else {
                // Миниатюры - создаем обертку
                const thumbnailWrapper = document.createElement('div');
                thumbnailWrapper.className = 'thumbnail-wrapper';
                thumbnailWrapper.style.flex = '0 0 auto';
                thumbnailWrapper.style.position = 'relative';
                thumbnailWrapper.style.backgroundColor = '#2a2f45';
                thumbnailWrapper.style.borderRadius = '6px';
                thumbnailWrapper.style.overflow = 'hidden';
                thumbnailWrapper.style.cursor = 'pointer';
                thumbnailWrapper.style.transition = 'all 0.2s ease';
                thumbnailWrapper.style.border = '2px solid transparent';
                
                // Рассчитываем размер миниатюры
                const baseSize = 160; // Фиксированный базовый размер
                const aspectRatio = 16/9;
                thumbnailWrapper.style.width = `${baseSize}px`;
                thumbnailWrapper.style.height = `${baseSize / aspectRatio}px`;
                
                // Добавляем видео в обертку
                video.style.width = '100%';
                video.style.height = '100%';
                video.style.objectFit = 'cover';
                video.style.position = 'absolute';
                video.style.top = '0';
                video.style.left = '0';
                
                thumbnailWrapper.appendChild(video);
                
                // Добавляем обработчик для клика по обертке
                thumbnailWrapper.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.enterPipMode(streamId);
                });
                
                thumbnailsRow.appendChild(thumbnailWrapper);
            }
        });
        
        thumbnailsContainer.appendChild(thumbnailsRow);
    }
    
    // Добавляем контейнеры в основной контейнер
    this.container.appendChild(mainVideoContainer);
    if (thumbnailsContainer) {
        this.container.appendChild(thumbnailsContainer);
    }
    
    // Добавляем CSS классы для стилизации
    this.container.style.transition = 'all 0.3s ease';
}

/**
 * Выход из режима с основным видео, возврат к сетке
 */
exitPipMode() {
    this.layoutMode = 'grid';
    this.mainVideoId = null;
    
    // Сохраняем все видео элементы
    const allVideos = Array.from(this.videoElements.values());
    
    // Очищаем контейнер
    while (this.container.firstChild) {
        this.container.removeChild(this.container.firstChild);
    }
    
    // Возвращаем все видео обратно в сетку
    allVideos.forEach(video => {
        // Сбрасываем все inline-стили
        video.style.width = '';
        video.style.height = '';
        video.style.maxWidth = '';
        video.style.maxHeight = '';
        video.style.objectFit = '';
        video.style.position = '';
        video.style.top = '';
        video.style.left = '';
        
        // Удаляем из родительской обертки если есть
        if (video.parentElement && 
            (video.parentElement.classList.contains('thumbnail-wrapper') || 
             video.parentElement.classList.contains('thumbnails-row'))) {
            video.parentElement.removeEventListener('click', video.parentElement.clickHandler);
            video.parentElement.remove();
        }
        
        // Добавляем видео обратно в контейнер
        this.container.appendChild(video);
    });
    
    // Обновляем сетку
    this.updateGridLayout();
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
        
        // Если мы в режиме PIP, не меняем layout
        if (this.layoutMode === 'pip') {
            return;
        }
        
        this.container.style.display = 'grid';
        this.container.style.flexDirection = '';
        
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
     * Удаляет поток из контейнера
     * @param {string} streamId 
     */
    removeStream(streamId) {
        const videoElement = this.videoElements.get(streamId);
        if (!videoElement) return false;
        
        // Если удаляем основное видео в PIP режиме, выходим из PIP
        if (this.layoutMode === 'pip' && this.mainVideoId === streamId) {
            this.exitPipMode();
        }
        
        // Удаляем обработчик события
        videoElement.removeEventListener('click', this.videoClickHandler);
        
        const stream = this.streams.get(streamId);
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }
        
        videoElement.srcObject = null;
        videoElement.remove();
        
        this.videoElements.delete(streamId);
        this.streams.delete(streamId);
        
        // Если в PIP режиме и основное видео удалили, выбираем новое основное
        if (this.layoutMode === 'pip' && this.videoElements.size > 0) {
            const firstVideoId = Array.from(this.videoElements.keys())[0];
            this.enterPipMode(firstVideoId);
        } else {
            this.updateGridLayout();
        }
        
        return true;
    }

    /**
     * Удаляет все потоки
     */
    removeAllStreams() {
        // Сбрасываем режим отображения
        this.layoutMode = 'grid';
        this.mainVideoId = null;
        
        const streamIds = Array.from(this.videoElements.keys());
        streamIds.forEach(id => this.removeStream(id));
    }

    // ... остальные методы остаются без изменений
}

