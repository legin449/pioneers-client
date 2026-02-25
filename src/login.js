var apiKey

loginButton.addEventListener("click", async () => {
    postData = {
        username: loginField.value,
        password: passwordField.value
    }
    logger(JSON.stringify(postData))
    fetch('http://81.23.153.140:8080/api/v1/login', {
        method: 'POST', // Specify the method
        headers: {
        'Content-Type': 'application/json', // Declare the content type
        },
        body: JSON.stringify(postData), // Convert data to a JSON string
    })
        .then(async response => {
            apiKey = response.json["token"]
            loginPanel.hidden = true
            app.hidden = false
            Caller = loginField.value
            welcome.innerText = welcome.innerText + " " + Caller
            await connectWS()
        })
        .then(data => console.log('Success:', data))
        .catch(error => console.error('Error posting data:', error));
})