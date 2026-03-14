import { VideoStreamManager } from '../features/call/videoManager.js';

export const videoManager = new VideoStreamManager('video-container');

if (typeof window !== 'undefined') {
    window.videoManager = videoManager;
}
