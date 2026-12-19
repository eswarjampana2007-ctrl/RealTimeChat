
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";

import {
    getAuth,
    GoogleAuthProvider,
    signInWithPopup,
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    getFirestore,
    doc,
    getDoc,
    setDoc,
    runTransaction,
    collection,
    addDoc,
    query,
    orderBy,
    onSnapshot,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";


// 1. Firebase Configuration
const firebaseConfig = {
    apiKey: "AIzaSyDPaB78eICZNViFqadEO_527fm-7pMYz4g",
    authDomain: "realtimechatweb-b23f8.firebaseapp.com",
    projectId: "realtimechatweb-b23f8",
    storageBucket: "realtimechatweb-b23f8.firebasestorage.app",
    messagingSenderId: "526323301305",
    appId: "1:526323301305:web:2b30c46e0c0004848b5468",
    measurementId: "G-PBC8MTJ4TX"
};


// 2. Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();


// 3. HTML Elements
const authContainer = document.getElementById("auth-container");
const chatContainer = document.getElementById("chat-container");

const googleLoginButton = document.getElementById("google-login-button");
const usernameSection = document.getElementById("username-section");
const usernameInput = document.getElementById("username");
const saveUsernameButton = document.getElementById("save-username-button");

const status = document.getElementById("status");
const userName = document.getElementById("user-name");
const logoutButton = document.getElementById("logout-button");

const recipientInput = document.getElementById("recipient-uid");
const startChatButton = document.getElementById("start-chat-button");

const messagesList = document.getElementById("messages-list");
const messageInput = document.getElementById("message-input");
const sendButton = document.getElementById("send-button");
const chatStatus = document.getElementById("chat-status");

const emojiButton = document.getElementById("emoji-button");
const emojiPicker = document.getElementById("emoji-picker");

const themeSelector = document.getElementById("theme-selector");
const typingIndicator = document.getElementById("typing-indicator");


// 4. Variables
let currentUser = null;
let currentProfile = null;
let activeChatId = null;

let activeFriendUsername = "";
let activeFriendPhotoURL = "";

let unsubscribeMessages = null;
let unsubscribeTyping = null;

let typingTimeout = null;
let isCurrentlyTyping = false;


// 5. Theme Selection
const availableThemes = [
    "classic", "love", "friendship", "business",
    "purple", "sunset", "ocean", "nature",
    "dark", "neon"
];

function applyTheme(theme) {
    if (!availableThemes.includes(theme)) {
        theme = "classic";
    }

    chatContainer.dataset.theme = theme;
    themeSelector.value = theme;

    localStorage.setItem("chatflow-theme", theme);
}

const savedTheme = localStorage.getItem("chatflow-theme") || "classic";
applyTheme(savedTheme);

themeSelector.addEventListener("change", () => {
    applyTheme(themeSelector.value);
});


// 6. Google Login
googleLoginButton.addEventListener("click", async () => {
    try {
        status.textContent = "Opening Google Login...";
        await signInWithPopup(auth, provider);
        status.textContent = "";
    } catch (error) {
        console.error(error);
        status.textContent = "Login failed: " + error.message;
    }
});


// 7. Authentication Status
onAuthStateChanged(auth, async (user) => {
    currentUser = user;

    if (unsubscribeMessages) {
        unsubscribeMessages();
        unsubscribeMessages = null;
    }

    if (unsubscribeTyping) {
        unsubscribeTyping();
        unsubscribeTyping = null;
    }

    stopTyping();

    activeChatId = null;
    currentProfile = null;
    activeFriendUsername = "";
    activeFriendPhotoURL = "";

    if (!user) {
        authContainer.style.display = "block";
        chatContainer.style.display = "none";
        usernameSection.style.display = "none";
        googleLoginButton.style.display = "block";

        status.textContent = "";
        chatStatus.textContent = "";
        typingIndicator.textContent = "";

        messagesList.innerHTML = `
            <p class="welcome-message">
                Welcome to ChatFlow! Start a conversation with a friend.
            </p>
        `;

        return;
    }

    try {
        const userRef = doc(db, "users", user.uid);
        const userSnapshot = await getDoc(userRef);

        if (userSnapshot.exists()) {
            currentProfile = userSnapshot.data();

            userName.textContent = "@" + currentProfile.username;

            authContainer.style.display = "none";
            chatContainer.style.display = "block";

        } else {
            authContainer.style.display = "block";
            chatContainer.style.display = "none";

            googleLoginButton.style.display = "none";
            usernameSection.style.display = "block";
            status.textContent = "Create your ChatFlow username.";
        }

    } catch (error) {
        console.error(error);
        authContainer.style.display = "block";
        status.textContent = "Account error: " + error.message;
    }
});


// 8. Create Username
saveUsernameButton.addEventListener("click", async () => {
    if (!currentUser) {
        status.textContent = "Please login first.";
        return;
    }

    const username = usernameInput.value.trim().toLowerCase();

    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
        status.textContent =
            "Username must be 3-20 characters using letters, numbers or underscores.";
        return;
    }

    try {
        saveUsernameButton.disabled = true;
        status.textContent = "Creating your account...";

        const userRef = doc(db, "users", currentUser.uid);
        const usernameRef = doc(db, "usernames", username);

        await runTransaction(db, async (transaction) => {
            const usernameSnapshot = await transaction.get(usernameRef);

            if (usernameSnapshot.exists()) {
                throw new Error("This username is already taken.");
            }

            transaction.set(usernameRef, {
                uid: currentUser.uid,
                username: username
            });

            transaction.set(userRef, {
                uid: currentUser.uid,
                username: username,
                displayName: currentUser.displayName || "",
                photoURL: currentUser.photoURL || "",
                createdAt: serverTimestamp()
            });
        });

        currentProfile = {
            uid: currentUser.uid,
            username: username,
            displayName: currentUser.displayName || "",
            photoURL: currentUser.photoURL || ""
        };

        userName.textContent = "@" + username;

        authContainer.style.display = "none";
        chatContainer.style.display = "block";

        chatStatus.textContent = "Account created successfully!";

    } catch (error) {
        console.error(error);
        status.textContent = error.message;
    } finally {
        saveUsernameButton.disabled = false;
    }
});


// 9. Update Typing Status
async function updateTypingStatus(isTyping) {
    if (!currentUser || !activeChatId) return;

    try {
        const typingRef = doc(
            db,
            "chats",
            activeChatId,
            "typing",
            currentUser.uid
        );

        await setDoc(typingRef, {
            uid: currentUser.uid,
            isTyping: isTyping,
            updatedAt: serverTimestamp()
        });

    } catch (error) {
        console.error("Typing status error:", error);
    }
}


// 10. Stop Typing
function stopTyping() {
    clearTimeout(typingTimeout);

    if (isCurrentlyTyping) {
        isCurrentlyTyping = false;
        updateTypingStatus(false);
    }
}


// 11. Listen for Typing
function listenForTyping(chatId) {
    if (unsubscribeTyping) {
        unsubscribeTyping();
    }

    typingIndicator.textContent = "";

    const typingRef = collection(db, "chats", chatId, "typing");

    unsubscribeTyping = onSnapshot(typingRef, (snapshot) => {
        let friendIsTyping = false;

        snapshot.forEach((typingDoc) => {
            const typingData = typingDoc.data();

            if (
                typingData.uid !== currentUser.uid &&
                typingData.isTyping === true
            ) {
                friendIsTyping = true;
            }
        });

        typingIndicator.textContent = friendIsTyping
            ? "✍️ Your friend is typing..."
            : "";

    }, (error) => {
        console.error("Typing listener error:", error);
    });
}


// 12. Create Sender Profile Picture
function createSenderAvatar(photoURL, username) {
    const avatar = document.createElement("img");

    avatar.classList.add("message-avatar");
    avatar.alt = username + " profile picture";
    avatar.loading = "lazy";

    if (photoURL) {
        avatar.src = photoURL;
    } else {
        avatar.style.display = "none";
    }

    avatar.onerror = () => {
        avatar.style.display = "none";
    };

    return avatar;
}


// 13. Start Chat
startChatButton.addEventListener("click", async () => {
    if (!currentUser || !currentProfile) {
        chatStatus.textContent = "Please login first.";
        return;
    }

    const friendUsername = recipientInput.value.trim().toLowerCase();

    if (!friendUsername) {
        chatStatus.textContent = "Enter your friend's username.";
        return;
    }

    if (friendUsername === currentProfile.username) {
        chatStatus.textContent = "You cannot chat with yourself.";
        return;
    }

    try {
        startChatButton.disabled = true;
        chatStatus.textContent = "Finding your friend...";

        const usernameRef = doc(db, "usernames", friendUsername);
        const usernameSnapshot = await getDoc(usernameRef);

        if (!usernameSnapshot.exists()) {
            chatStatus.textContent = "Username not found.";
            return;
        }

        const friendUid = usernameSnapshot.data().uid;

        // Retrieve friend's profile from Firestore
        const friendProfileRef = doc(db, "users", friendUid);
        const friendProfileSnapshot = await getDoc(friendProfileRef);

        if (!friendProfileSnapshot.exists()) {
            chatStatus.textContent = "Friend profile not found.";
            return;
        }

        const friendProfile = friendProfileSnapshot.data();

        activeFriendUsername = friendProfile.username || friendUsername;
        activeFriendPhotoURL = friendProfile.photoURL || "";

        const members = [currentUser.uid, friendUid].sort();
        const chatId = members.join("_");

        const chatRef = doc(db, "chats", chatId);

        await setDoc(chatRef, {
            members: members,
            createdAt: serverTimestamp()
        }, { merge: true });

        // Stop typing in the previous chat before switching
        stopTyping();

        activeChatId = chatId;

        chatStatus.textContent =
            "Chat started with @" + activeFriendUsername;

        messagesList.innerHTML = "";

        if (unsubscribeMessages) {
            unsubscribeMessages();
        }

        const messagesRef = collection(
            db,
            "chats",
            chatId,
            "messages"
        );

        const messagesQuery = query(
            messagesRef,
            orderBy("createdAt", "asc")
        );

        unsubscribeMessages = onSnapshot(messagesQuery, (snapshot) => {
            messagesList.innerHTML = "";

            if (snapshot.empty) {
                messagesList.innerHTML = `
                    <p class="welcome-message">
                        No messages yet. Say hello!
                    </p>
                `;
                return;
            }

            snapshot.forEach((messageDoc) => {
                const message = messageDoc.data();

                const isMyMessage =
                    message.senderId === currentUser.uid;

                const messageElement = document.createElement("div");
                messageElement.classList.add("message");

                if (isMyMessage) {
                    messageElement.classList.add("my-message");
                }

                // Select correct sender details
                const senderUsername = isMyMessage
                    ? currentProfile.username
                    : activeFriendUsername;

                const senderPhotoURL = isMyMessage
                    ? (currentProfile.photoURL || currentUser.photoURL || "")
                    : activeFriendPhotoURL;

                // Sender profile picture
                const senderAvatar = createSenderAvatar(
                    senderPhotoURL,
                    senderUsername
                );

                // Sender username
                const senderName = document.createElement("small");

                senderName.textContent = "@" + senderUsername;
                senderName.classList.add("sender-name");

                // Message text
                const messageText = document.createElement("div");
                messageText.textContent = message.text || "";

                // Message time
                const messageTime = document.createElement("small");

                if (message.createdAt) {
                    messageTime.textContent =
                        message.createdAt.toDate().toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit"
                        });
                } else {
                    messageTime.textContent = "Sending...";
                }

                messageTime.classList.add("message-time");

                // Add all elements
                messageElement.appendChild(senderAvatar);
                messageElement.appendChild(senderName);
                messageElement.appendChild(messageText);
                messageElement.appendChild(messageTime);

                messagesList.appendChild(messageElement);
            });

            messagesList.scrollTop = messagesList.scrollHeight;

        }, (error) => {
            console.error(error);
            chatStatus.textContent =
                "Message loading error: " + error.message;
        });

        listenForTyping(chatId);

    } catch (error) {
        console.error(error);
        chatStatus.textContent = "Chat failed: " + error.message;

    } finally {
        startChatButton.disabled = false;
    }
});


// 14. Detect When User Types
messageInput.addEventListener("input", () => {
    if (!activeChatId || !currentUser) return;

    if (messageInput.value.trim().length > 0) {
        if (!isCurrentlyTyping) {
            isCurrentlyTyping = true;
            updateTypingStatus(true);
        }

        clearTimeout(typingTimeout);

        typingTimeout = setTimeout(() => {
            stopTyping();
        }, 1500);

    } else {
        stopTyping();
    }
});


// 15. Send Message
async function sendMessage() {
    if (!currentUser) {
        chatStatus.textContent = "Please login first.";
        return;
    }

    if (!activeChatId) {
        chatStatus.textContent = "Start a chat first.";
        return;
    }

    const messageText = messageInput.value.trim();

    if (!messageText) return;

    try {
        sendButton.disabled = true;

        stopTyping();

        const messagesRef = collection(
            db,
            "chats",
            activeChatId,
            "messages"
        );

        await addDoc(messagesRef, {
            text: messageText,
            senderId: currentUser.uid,
            createdAt: serverTimestamp()
        });

        messageInput.value = "";
        chatStatus.textContent = "";

    } catch (error) {
        console.error(error);
        chatStatus.textContent = "Send failed: " + error.message;

    } finally {
        sendButton.disabled = false;
        messageInput.focus();
    }
}


// 16. Send Button
sendButton.addEventListener("click", sendMessage);


// 17. Enter to Send
messageInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        sendMessage();
    }
});


// 18. Logout
logoutButton.addEventListener("click", async () => {
    try {
        stopTyping();

        if (unsubscribeMessages) {
            unsubscribeMessages();
            unsubscribeMessages = null;
        }

        if (unsubscribeTyping) {
            unsubscribeTyping();
            unsubscribeTyping = null;
        }

        await signOut(auth);

    } catch (error) {
        console.error(error);
        chatStatus.textContent = "Logout failed: " + error.message;
    }
});


// 19. Emoji Picker
emojiButton.addEventListener("click", () => {
    const isHidden = emojiPicker.style.display === "none";

    emojiPicker.style.display = isHidden ? "flex" : "none";
});


// 20. Select Emoji
emojiPicker.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", () => {
        messageInput.value += button.textContent;
        messageInput.focus();

        emojiPicker.style.display = "none";

        // Trigger typing indicator for selected emoji
        messageInput.dispatchEvent(new Event("input"));
    });
});
