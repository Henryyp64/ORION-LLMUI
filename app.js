document.addEventListener('DOMContentLoaded', () => {
    // UI Elements
    const settingsBtn = document.getElementById('settings-btn');
    const settingsModal = document.getElementById('settings-modal');
    const closeSettingsBtn = document.getElementById('close-settings-btn');
    const saveSettingsBtn = document.getElementById('save-settings-btn');
    const baseUrlInput = document.getElementById('base-url');
    const apiKeyInput = document.getElementById('api-key');
    const statusMessage = document.getElementById('connection-status');
    const modelSelector = document.getElementById('model-selector');
    
    const chatForm = document.getElementById('chat-form');
    const messageInput = document.getElementById('message-input');
    const sendBtn = document.getElementById('send-btn');
    const chatHistory = document.getElementById('chat-history');

    // State
    let baseUrl = localStorage.getItem('orion_baseUrl') || '';
    let apiKey = localStorage.getItem('orion_apiKey') || '';
    let currentModel = localStorage.getItem('orion_currentModel') || '';
    
    let messages = []; // Chat clears on refresh
    let isGenerating = false;

    // Initialize Markdown options
    marked.setOptions({
        breaks: true,
        gfm: true
    });

    // Auto-resize textarea
    messageInput.addEventListener('input', function() {
        this.style.height = 'auto';
        this.style.height = (this.scrollHeight) + 'px';
        if (this.value.trim() !== '' && !isGenerating) {
            sendBtn.disabled = false;
        } else {
            sendBtn.disabled = true;
        }
    });

    messageInput.addEventListener('keydown', function(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (this.value.trim() !== '' && !isGenerating) {
                chatForm.dispatchEvent(new Event('submit'));
            }
        }
    });

    // Settings Modal
    function openSettings() {
        baseUrlInput.value = baseUrl;
        apiKeyInput.value = apiKey;
        statusMessage.textContent = '';
        statusMessage.className = 'status-message';
        settingsModal.classList.remove('hidden');
    }

    function closeSettings() {
        settingsModal.classList.add('hidden');
    }

    settingsBtn.addEventListener('click', openSettings);
    closeSettingsBtn.addEventListener('click', closeSettings);
    
    // Initial check
    if (!baseUrl || !apiKey) {
        openSettings();
    } else {
        fetchModels();
    }

    // Save Settings
    saveSettingsBtn.addEventListener('click', async () => {
        const url = baseUrlInput.value.trim().replace(/\/$/, '');
        const key = apiKeyInput.value.trim();
        
        if (!url || !key) {
            showStatus('Please provide both URL and API Key', 'error');
            return;
        }

        saveSettingsBtn.disabled = true;
        saveSettingsBtn.textContent = 'Connecting...';

        try {
            const response = await fetch(`${url}/models`, {
                headers: {
                    'Authorization': `Bearer ${key}`
                }
            });

            if (response.ok) {
                baseUrl = url;
                apiKey = key;
                localStorage.setItem('orion_baseUrl', baseUrl);
                localStorage.setItem('orion_apiKey', apiKey);
                
                showStatus('Connected successfully!', 'success');
                setTimeout(() => {
                    closeSettings();
                    fetchModels();
                }, 1000);
            } else {
                showStatus(`Connection failed: ${response.statusText}`, 'error');
            }
        } catch (error) {
            showStatus('Connection failed. Check URL and CORS.', 'error');
            console.error(error);
        } finally {
            saveSettingsBtn.disabled = false;
            saveSettingsBtn.textContent = 'Save & Connect';
        }
    });

    function showStatus(message, type) {
        statusMessage.textContent = message;
        statusMessage.className = `status-message ${type}`;
    }

    // Fetch Models
    async function fetchModels() {
        if (!baseUrl || !apiKey) return;
        
        try {
            const response = await fetch(`${baseUrl}/models`, {
                headers: {
                    'Authorization': `Bearer ${apiKey}`
                }
            });
            
            if (response.ok) {
                const data = await response.json();
                const models = data.data || [];
                
                modelSelector.innerHTML = '';
                models.forEach(model => {
                    const option = document.createElement('option');
                    option.value = model.id;
                    option.textContent = model.name || model.id;
                    modelSelector.appendChild(option);
                });
                
                if (models.length > 0) {
                    if (currentModel && models.some(m => m.id === currentModel)) {
                        modelSelector.value = currentModel;
                    } else {
                        modelSelector.value = models[0].id;
                        currentModel = models[0].id;
                        localStorage.setItem('orion_currentModel', currentModel);
                    }
                }
            }
        } catch (error) {
            console.error("Failed to fetch models", error);
        }
    }

    modelSelector.addEventListener('change', (e) => {
        currentModel = e.target.value;
        localStorage.setItem('orion_currentModel', currentModel);
    });

    // Chat handling
    function appendMessage(role, content) {
        // Remove welcome message if it exists
        const welcome = document.querySelector('.welcome-message');
        if (welcome) welcome.remove();

        const msgDiv = document.createElement('div');
        msgDiv.className = `message ${role}`;
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'content';
        
        if (role === 'user') {
            contentDiv.textContent = content;
        } else {
            contentDiv.innerHTML = marked.parse(content);
        }
        
        msgDiv.appendChild(contentDiv);
        chatHistory.appendChild(msgDiv);
        chatHistory.scrollTop = chatHistory.scrollHeight;
        
        return msgDiv;
    }

    chatForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const content = messageInput.value.trim();
        if (!content || isGenerating) return;
        
        if (!currentModel) {
            alert('Please select a model first.');
            if (!baseUrl || !apiKey) openSettings();
            return;
        }

        // Add user message
        appendMessage('user', content);
        messages.push({ role: 'user', content: content });
        
        // Reset input
        messageInput.value = '';
        messageInput.style.height = 'auto';
        sendBtn.disabled = true;
        isGenerating = true;

        // Add typing indicator
        const typingDiv = document.createElement('div');
        typingDiv.className = 'typing-indicator';
        typingDiv.textContent = 'ORION is thinking...';
        chatHistory.appendChild(typingDiv);
        chatHistory.scrollTop = chatHistory.scrollHeight;

        try {
            const response = await fetch(`${baseUrl}/chat/completions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model: currentModel,
                    messages: messages,
                    stream: true
                })
            });

            typingDiv.remove();

            if (!response.ok) {
                throw new Error(`API Error: ${response.statusText}`);
            }

            // Create assistant message container for streaming
            const msgDiv = document.createElement('div');
            msgDiv.className = 'message assistant';
            const contentDiv = document.createElement('div');
            contentDiv.className = 'content';
            msgDiv.appendChild(contentDiv);
            chatHistory.appendChild(msgDiv);

            const reader = response.body.getReader();
            const decoder = new TextDecoder("utf-8");
            let assistantContent = '';

            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                
                const chunk = decoder.decode(value, { stream: true });
                const lines = chunk.split('\n');
                
                for (const line of lines) {
                    if (line.startsWith('data: ') && line !== 'data: [DONE]') {
                        try {
                            const data = JSON.parse(line.substring(6));
                            if (data.choices && data.choices[0].delta && data.choices[0].delta.content) {
                                assistantContent += data.choices[0].delta.content;
                                contentDiv.innerHTML = marked.parse(assistantContent);
                                chatHistory.scrollTop = chatHistory.scrollHeight;
                            }
                        } catch (e) {
                            console.error("Error parsing stream chunk", e);
                        }
                    }
                }
            }
            
            messages.push({ role: 'assistant', content: assistantContent });

        } catch (error) {
            typingDiv.remove();
            appendMessage('assistant', `**Error:** ${error.message}`);
        } finally {
            isGenerating = false;
            if (messageInput.value.trim() !== '') {
                sendBtn.disabled = false;
            }
            messageInput.focus();
        }
    });
});
