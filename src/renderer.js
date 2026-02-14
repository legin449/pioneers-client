const startButton = document.getElementById('startButton')
const stopButton = document.getElementById('stopButton')
const camButton = document.getElementById('camera')
const displayVideo = document.getElementById('displayVideo')
const cameraVideo = document.getElementById('cameraVideo')

startButton.addEventListener('click', () => {
  navigator.mediaDevices.getDisplayMedia({
    audio: true,
    video: {
      width: 2560,
      height: 1440,
      frameRate: 120
    }
  }).then(stream => {
    displayVideo.srcObject = stream
    displayVideo.onloadedmetadata = (e) => displayVideo.play()
  }).catch(e => console.log(e))
})

stopButton.addEventListener('click', () => {
  displayVideo.pause()
})

camButton.addEventListener('click', () => {
  navigator.mediaDevices.getUserMedia({
      video: {
        width: 640,
        height: 480,
        frameRate: 30
      },
      audio: true
    })
    .then(stream => {
      cameraVideo.srcObject = stream;
      cameraVideo.onloadedmetadata = (e) => cameraVideo.play();
    })
    .catch(err => {
      console.error("Error accessing camera: ", err);
      // Handle permission denied or no camera available
    });
})