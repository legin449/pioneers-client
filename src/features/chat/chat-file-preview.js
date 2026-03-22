export function createChatFileManager({
    chatInput,
    t,
    formatFileSize,
    getFileIcon,
    isChatActive,
    onFilesChanged,
    onUserRemovedAllFiles,
    setStatus
}) {
    let pendingFiles = [];
    let uploadProgressEl = null;

    function setPendingFiles(files) {
        pendingFiles = [...files];
        if (typeof onFilesChanged === 'function') {
            onFilesChanged(pendingFiles);
        }
    }

    function clearFilesPreviewUi() {
        const singlePreview = document.querySelector('.file-preview');
        if (singlePreview) {
            singlePreview.remove();
        }
        const multiPreview = document.getElementById('pending-files-preview');
        if (multiPreview) {
            multiPreview.remove();
        }
    }

    function insertPreviewBeforeInput(previewEl) {
        const messenger = document.querySelector('.messenger');
        if (messenger) {
            messenger.insertBefore(previewEl, chatInput);
        }
    }

    function clearPendingFiles(userAction = false) {
        clearFilesPreviewUi();
        setPendingFiles([]);
        if (userAction && typeof onUserRemovedAllFiles === 'function') {
            onUserRemovedAllFiles();
        }
    }

    /**
     * Shows upload progress UI
     * @param {string} fileName - Name of the file being uploaded
     * @param {number} progress - Upload progress (0-100)
     */
    function showUploadProgress(fileName, progress) {
        if (!uploadProgressEl) {
            uploadProgressEl = document.createElement('div');
            uploadProgressEl.className = 'upload-progress-container';
            uploadProgressEl.id = 'upload-progress';
            insertPreviewBeforeInput(uploadProgressEl);
        }

        const safeProgress = Math.min(100, Math.max(0, Math.round(progress)));
        uploadProgressEl.innerHTML = `
            <div class="upload-progress-info">
                <span class="upload-progress-icon">📄</span>
                <span class="upload-progress-name">${escapeHtml(fileName)}</span>
                <span class="upload-progress-percent">${safeProgress}%</span>
            </div>
            <div class="upload-progress-bar-container">
                <div class="upload-progress-bar" style="width: ${safeProgress}%"></div>
            </div>
        `;
        uploadProgressEl.style.display = 'block';
    }

    /**
     * Hides upload progress UI
     */
    function hideUploadProgress() {
        if (uploadProgressEl) {
            uploadProgressEl.style.display = 'none';
            uploadProgressEl.innerHTML = '';
        }
    }

    /**
     * Escapes HTML special characters
     * @param {string} text - Text to escape
     * @returns {string}
     */
    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function showSingleFilePreview(file) {
        const preview = document.createElement('div');
        preview.className = 'file-preview';

        if (file.type.startsWith('image/')) {
            const img = document.createElement('img');
            img.className = 'file-preview-image';
            img.src = URL.createObjectURL(file);
            preview.appendChild(img);
        }

        const info = document.createElement('div');
        info.className = 'file-preview-info';
        info.innerHTML = `<span class="file-preview-name">${file.name}</span><span class="file-preview-size">(${formatFileSize(file.size)})</span><button class="file-preview-remove" title="Remove file">×</button>`;
        info.querySelector('.file-preview-remove').addEventListener('click', () => clearPendingFiles(true));
        preview.appendChild(info);
        insertPreviewBeforeInput(preview);
    }

    function showFilesPreview(files) {
        clearFilesPreviewUi();
        setPendingFiles(files);

        if (files.length === 1) {
            showSingleFilePreview(files[0]);
            setStatus(t('chat.fileReady') || 'File ready to send');
            return;
        }

        const container = document.createElement('div');
        container.className = 'pending-files-container';
        container.id = 'pending-files-preview';

        files.forEach((file, index) => {
            const thumb = document.createElement('div');
            thumb.className = 'pending-file-thumb';

            if (file.type.startsWith('image/')) {
                const img = document.createElement('img');
                img.src = URL.createObjectURL(file);
                thumb.appendChild(img);
            } else {
                const icon = document.createElement('div');
                icon.className = 'file-icon';
                icon.textContent = getFileIcon(file.type);
                thumb.appendChild(icon);
            }

            const removeBtn = document.createElement('div');
            removeBtn.className = 'pending-file-remove';
            removeBtn.textContent = '×';
            removeBtn.onclick = () => {
                const nextFiles = pendingFiles.filter((_, fileIndex) => fileIndex !== index);
                if (nextFiles.length === 0) {
                    clearPendingFiles(true);
                } else {
                    showFilesPreview(nextFiles);
                }
            };

            thumb.appendChild(removeBtn);
            container.appendChild(thumb);
        });

        insertPreviewBeforeInput(container);
        setStatus(t('chat.filesReady') || `${files.length} files ready to send`);
    }

    function handleFileSelect(event) {
        const files = Array.from(event.target.files);
        if (files.length === 0 || !isChatActive()) {
            return;
        }
        showFilesPreview(files);
        event.target.value = '';
    }

    /**
     * Handles drag over event for file drop zone.
     * @param {DragEvent} event 
     */
    function handleDragOver(event) {
        if (!isChatActive()) return;
        event.preventDefault();
        event.stopPropagation();
        
        const dropZone = document.querySelector('.chat-input');
        if (dropZone) {
            dropZone.classList.add('drag-over');
        }
    }

    /**
     * Handles drag leave event for file drop zone.
     * @param {DragEvent} event 
     */
    function handleDragLeave(event) {
        event.preventDefault();
        event.stopPropagation();
        
        const dropZone = document.querySelector('.chat-input');
        if (dropZone) {
            dropZone.classList.remove('drag-over');
        }
    }

    /**
     * Handles file drop event.
     * @param {DragEvent} event 
     */
    function handleDrop(event) {
        event.preventDefault();
        event.stopPropagation();
        
        const dropZone = document.querySelector('.chat-input');
        if (dropZone) {
            dropZone.classList.remove('drag-over');
        }
        
        if (!isChatActive()) return;
        
        const files = Array.from(event.dataTransfer.files);
        if (files.length === 0) return;
        
        showFilesPreview(files);
    }

    /**
     * Initializes drag and drop for file upload.
     */
    function initDragAndDrop() {
        const dropZone = document.querySelector('.chat-input');
        if (!dropZone) return;
        
        dropZone.addEventListener('dragover', handleDragOver);
        dropZone.addEventListener('dragleave', handleDragLeave);
        dropZone.addEventListener('drop', handleDrop);
    }

    function openFilePicker() {
        if (!isChatActive()) return;

        let fileInput = document.getElementById('chat-file-input');
        if (!fileInput) {
            fileInput = document.createElement('input');
            fileInput.type = 'file';
            fileInput.id = 'chat-file-input';
            fileInput.accept = 'image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.zip,.rar,.ppt,.pptx,.xls,.xlsx,.mp3,.mp4,.mov,.avi';
            fileInput.multiple = true;
            fileInput.style.display = 'none';
            fileInput.addEventListener('change', handleFileSelect);
            document.body.appendChild(fileInput);
        }
        fileInput.click();
    }

    return {
        openFilePicker,
        getPendingFiles: () => pendingFiles,
        clearPendingFiles,
        showUploadProgress,
        hideUploadProgress,
        initDragAndDrop
    };
}
