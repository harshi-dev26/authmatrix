import React, { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import ApprovalPrompt from "../components/ApprovalPrompt";
import { access } from "../utils/live";
import { Badge, Button, styles } from "../components/ui";

const sessionKey = "authmatrix.admin.session";

export default function ApprovalScreen() {
  const [session, setSession] = useState(null);
  const activeToken = useRef(null);
  const [status, setStatus] = useState("All");
  const [menuOpen, setMenuOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

  const disconnect = useCallback((notice = "Account disconnected.") => {
    activeToken.current = null;
    setSession(null);
    setStatus("All");
    setMenuOpen(false);
    setItems([]);
    setMessage(notice);
  }, []);

  const refresh = useCallback(async (current) => {
    if (!current) return;
    try {
      const result = await access("list", {}, current.token);
      if (activeToken.current !== current.token) return;
      setItems(result.requests);
      setMessage("");
    } catch (error) {
      if (activeToken.current !== current.token) return;
      if (/sign in|expired/i.test(error.message)) await disconnect("Session expired. Connect again.");
      else setMessage(error.message);
    }
  }, [disconnect]);

  useEffect(() => {
    // Remove sessions saved by earlier releases. Each launch starts signed out.
    SecureStore.deleteItemAsync(sessionKey).catch(() => {});
  }, []);

  useEffect(() => {
    if (!session) return undefined;
    const timer = setInterval(() => refresh(session), 4000);
    return () => clearInterval(timer);
  }, [refresh, session]);

  async function connect() {
    try {
      setMessage("Connecting account…");
      const next = await access("login", { email, password });
      activeToken.current = next.token;
      setItems([]);
      setSession(next);
      setPassword("");
      await refresh(next);
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function decide(requestId, status) {
    const item = items.find((request) => request.requestId === requestId);
    try {
      await access("decide", { requestId, userId: item.userId, status }, session.token);
      setMessage(status === "approved" ? "Student request approved." : "Student request denied.");
      await refresh(session);
    } catch (error) {
      setMessage(error.message);
    }
  }

  const visible = status === "All" ? items : items.filter((item) => item.status === status.toLowerCase());

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>{session ? "Approvals" : "Sign in"}</Text>
      {!session ? (
        <View style={styles.card}>
          <Text style={styles.heading}>Student or admin account</Text>
          <Text style={styles.body}>Sign in to view your requests.</Text>
          <Text>Email address</Text>
          <TextInput accessibilityLabel="Email address" style={styles.input} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
          <Text>Password</Text>
          <TextInput accessibilityLabel="assigned password" style={styles.input} secureTextEntry placeholder="Enter assigned password" value={password} onChangeText={setPassword} />
          <Button primary label="Sign in" onPress={connect} />
          <Text>Choose an assigned account</Text>
          <View style={styles.row}>
            {["student", "admin"].map((role) => (
              <Button key={role} label={role === "student" ? "Fill Student Email" : "Fill Admin Email"} onPress={() => {
                setEmail(role + "@authmatrix.test");
                setPassword(role === "student" ? "StudentDemo1" : "AdminDemo1");
                setMessage(role === "student" ? "Student demo account filled." : "Admin demo account filled.");
              }} />
            ))}
          </View>
        </View>
      ) : (
        <>
          <View style={styles.card}>
            <Text style={styles.heading}>Status</Text>
            <Button label={`Status: ${status} ▾`} onPress={() => setMenuOpen(!menuOpen)} />
            {menuOpen && ["All", "Pending", "Approved", "Denied"].map((choice) => (
              <Button key={choice} label={choice === status ? "✓ " + choice : choice} onPress={() => {
                setStatus(choice);
                setMenuOpen(false);
              }} />
            ))}
          </View>
          {visible.map((item) => session.user.role === "admin" && item.status === "pending" ? (
            <ApprovalPrompt key={item.requestId} item={item} onDecision={decide} />
          ) : (
            <View key={item.requestId} style={styles.card}>
              <Badge kind={item.status} />
              <Text style={styles.body}>{item.reason}</Text>
              <Text selectable>{item.userEmail} · {item.requestId}</Text>
            </View>
          ))}
          {!visible.length && <Text accessibilityLiveRegion="polite">{status === "All" ? "No requests yet." : `No ${status.toLowerCase()} requests.`}</Text>}
          <Button label="Refresh Requests" onPress={() => refresh(session)} />
          <Button label="Sign out" onPress={() => disconnect()} />
        </>
      )}
      <Text accessibilityLiveRegion="polite" style={styles.body}>{message}</Text>
    </ScrollView>
  );
}
