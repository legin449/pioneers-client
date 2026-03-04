var apiKey
if (serverUrlField) {
    serverUrlField.value = getApiBaseUrl();
}

/**
 * Handles login button click: authorizes user, stores token and starts WS session.
 *
 * @returns {Promise<void>}
 */
loginButton.addEventListener("click", async () => {
    try {
        const normalizedServerUrl = setServerBaseUrl(serverUrlField?.value || '');
        if (serverUrlField) {
            serverUrlField.value = normalizedServerUrl;
        }
    } catch (error) {
        console.error(error);
        alert('Введите корректный Server URL');
        return;
    }

    const postData = {
        username: loginField.value,
        password: passwordField.value
    }
    logger(JSON.stringify(postData))
    fetch(getApiUrl('/api/v1/login'), {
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
});

[serverUrlField, loginField, passwordField].forEach((field) => {
    if (!field) {
        return;
    }

    field.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            loginButton.click();
        }
    });
});
