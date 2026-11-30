import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageCircle, X, Send, Headset, LoaderCircle } from 'lucide-react';
import { createClient } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import './LiveChat.css';

// Dedicated chat client prevents the admin login from being used as a customer.
const chatUrl = import.meta.env.VITE_SUPABASE_URL;
const chatKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const chatClient = chatUrl && chatKey ? createClient(chatUrl, chatKey, {
  auth: {
    storageKey: 'rdds_customer_chat_auth',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false
  }
}) : null;

export default function LiveChat() {
  const [open,setOpen]=useState(false);
  const [session,setSession]=useState(null);
  const [conversation,setConversation]=useState(null);
  const [messages,setMessages]=useState([]);
  const [draft,setDraft]=useState('');
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('Connecting to support…');
  const [customerLabel,setCustomerLabel]=useState('Guest visitor');
  const endRef=useRef(null);

  useEffect(()=>{
    if(!chatClient){setStatus('Chat is temporarily unavailable.');return;}
    let alive=true;

    const loadCustomerConversation=async active=>{
      if(!alive||!active)return;
      setSession(active);
      const isGuest=Boolean(active.user.is_anonymous);
      const customerName=active.user.user_metadata?.full_name || active.user.user_metadata?.name || (active.user.email ? active.user.email.split('@')[0] : 'Guest visitor');
      setCustomerLabel(isGuest ? 'Guest visitor' : `${customerName}${active.user.email ? ' · '+active.user.email : ''}`);
      const {data,error}=await chatClient.from('chat_conversations')
        .select('*').eq('customer_id',active.user.id).eq('status','open')
        .order('last_message_at',{ascending:false}).limit(1).maybeSingle();
      if(!alive)return;
      if(error){setStatus('Could not load support chat: '+error.message);return;}
      setConversation(data||null);
      if(data && !isGuest){
        const {error:profileError}=await chatClient.from('chat_conversations').update({customer_name:customerName,customer_email:active.user.email||null}).eq('id',data.id);
        if(profileError){setStatus('Chat connected, but profile details could not sync.');return;}
      }
      setStatus(data?'We usually reply as soon as possible.':'Send us a message to start a conversation.');
    };

    const activateChat=async accountSession=>{
      // A signed-in customer uses their actual account identity. Never copy an admin session.
      setConversation(null);
      setMessages([]);
      if(accountSession?.user && accountSession.user.app_metadata?.app_role!=='admin'){
        const {data,error}=await chatClient.auth.setSession({
          access_token:accountSession.access_token,
          refresh_token:accountSession.refresh_token
        });
        if(error){if(alive)setStatus('Customer account connection failed: '+error.message);return;}
        await loadCustomerConversation(data.session);
        return;
      }

      // Admins and signed-out visitors use a separate anonymous chat identity.
      const {data:{session:stored}}=await chatClient.auth.getSession();
      let active=stored;
      if(active?.user?.app_metadata?.app_role==='admin') active=null;
      if(!active){
        await chatClient.auth.signOut();
        const {data,error}=await chatClient.auth.signInAnonymously();
        if(error){if(alive)setStatus('Guest chat login failed: '+error.message);return;}
        active=data.session;
      }
      await loadCustomerConversation(active);
    };

    const authSubscription=supabase?.auth.onAuthStateChange((_event,nextSession)=>{
      // INITIAL_SESSION also supplies the current login, avoiding competing init requests.
      activateChat(nextSession);
    });
    if(!supabase){
      activateChat(null);
    }

    return ()=>{
      alive=false;
      authSubscription?.data?.subscription?.unsubscribe();
    };
  },[]);

  useEffect(()=>{
    if(!conversation||!session||!chatClient)return;
    let alive=true;
    const load=async()=>{
      const {data,error}=await chatClient.from('chat_messages').select('*')
        .eq('conversation_id',conversation.id).order('created_at',{ascending:true});
      if(alive&&!error)setMessages(data||[]);
    };
    load();
    const channel=chatClient.channel('customer-chat-'+conversation.id)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'chat_messages',filter:'conversation_id=eq.'+conversation.id},payload=>{
        setMessages(old=>old.some(m=>m.id===payload.new.id)?old:[...old,payload.new]);
      }).subscribe();
    return ()=>{alive=false;chatClient.removeChannel(channel);};
  },[conversation?.id,session?.user?.id]);

  useEffect(()=>{endRef.current?.scrollIntoView({behavior:'smooth'});},[messages,open]);

  const send=async e=>{
    e?.preventDefault();
    const message=draft.trim();
    if(!message||!chatClient||busy)return;
    setBusy(true);

    // Retry session setup on demand so the Send button never silently stays disabled
    // if the initial auth event was missed or anonymous auth is still initializing.
    let activeSession=session;
    if(!activeSession){
      const {data:{session:accountSession}}=supabase
        ? await supabase.auth.getSession()
        : {data:{session:null}};
      if(accountSession?.user && accountSession.user.app_metadata?.app_role!=='admin'){
        const {data,error}=await chatClient.auth.setSession({
          access_token:accountSession.access_token,
          refresh_token:accountSession.refresh_token
        });
        if(error){setStatus('Customer account connection failed: '+error.message);setBusy(false);return;}
        activeSession=data.session;
      }else{
        const {data:{session:stored}}=await chatClient.auth.getSession();
        activeSession=stored?.user?.app_metadata?.app_role==='admin'?null:stored;
        if(!activeSession){
          await chatClient.auth.signOut();
          const {data,error}=await chatClient.auth.signInAnonymously();
          if(error){setStatus('Guest chat login failed: '+error.message+' — please enable Anonymous Sign-Ins in Supabase Auth.');setBusy(false);return;}
          activeSession=data.session;
        }
      }
      setSession(activeSession);
    }
    let activeConversation=conversation;
    if(!activeConversation){
      const {data,error}=await chatClient.from('chat_conversations').insert({
        customer_id:activeSession.user.id,
        customer_name:activeSession.user.is_anonymous ? 'Guest visitor' : (activeSession.user.user_metadata?.full_name || activeSession.user.user_metadata?.name || activeSession.user.email?.split('@')[0] || 'Customer'),
        customer_email:activeSession.user.email || null,
        last_message:message
      }).select('*').single();
      if(error){setStatus('Could not start chat: '+error.message);setBusy(false);return;}
      activeConversation=data;
      setConversation(data);
    } else {
      const {error:updateError}=await chatClient.from('chat_conversations')
        .update({last_message:message,last_message_at:new Date().toISOString()})
        .eq('id',activeConversation.id);
      if(updateError){setStatus('Could not update chat: '+updateError.message);setBusy(false);return;}
    }
    const {error}=await chatClient.from('chat_messages').insert({
      conversation_id:activeConversation.id,
      sender_id:activeSession.user.id,
      sender_role:'customer',
      message
    });
    if(error){setStatus('Message could not be sent: '+error.message);}
    else {setDraft('');setStatus('Message sent. Our team will reply here live.');}
    setBusy(false);
  };

  // Keep the fixed launcher outside the inverted storefront shell so it stays viewport-pinned.
  return createPortal(<div className="live-chat-root">
    {open&&<section className="live-chat-panel" aria-label="Customer support chat">
      <header className="live-chat-head"><span className="live-chat-avatar"><Headset size={19}/></span><div><b>RDDS Customer Care</b><small><i/> Live support</small></div><button onClick={()=>setOpen(false)} aria-label="Close chat"><X size={19}/></button></header>
      <div className="live-chat-status">{status}<small className="live-chat-identity-label">{session?.user?.is_anonymous ? 'Guest chat' : 'Signed in: '+customerLabel}</small></div>
      <div className="live-chat-messages">
        {messages.length===0&&<div className="live-chat-welcome"><Headset size={25}/><b>How can we help?</b><span>Ask about products, custom designs, orders or delivery.</span></div>}
        {messages.map(m=><div key={m.id} className={'live-chat-bubble '+(m.sender_role==='customer'?'mine':'theirs')}><span>{m.message}</span><small>{new Date(m.created_at).toLocaleTimeString('en-PK',{hour:'2-digit',minute:'2-digit'})}</small></div>)}
        <div ref={endRef}/>
      </div>
      <form className="live-chat-compose" onSubmit={send}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Type your message…" maxLength={2000}/><button disabled={!draft.trim()||busy} aria-label="Send message">{busy?<LoaderCircle size={18} className="chat-spin"/>:<Send size={18}/>}</button></form>
      <div className="live-chat-foot">Private conversation · RDDS Customized</div>
    </section>}
    <button className={'live-chat-launch '+(open?'is-open':'')} onClick={()=>setOpen(v=>!v)} aria-label={open?'Close support chat':'Chat with us'}>{open?<X size={23}/>:<><MessageCircle size={22}/><span>Chat with us</span></>}</button>
  </div>, document.body);
}
