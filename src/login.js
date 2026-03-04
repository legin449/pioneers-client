var apiKey

/**
 * Handles login button click: authorizes user, stores token and starts WS session.
 *
 * @returns {Promise<void>}
 */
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
        .then(response => response.json())
        .then(async data => {
            apiKey = data["token"]
            loginPanel.hidden = true
            app.hidden = false
            Caller = loginField.value
            welcome.innerText = Caller
            await connectWS()
        })
        .catch(error => console.error('Error posting data:', error));
})
