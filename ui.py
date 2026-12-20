import streamlit as st
import requests

st.set_page_config(page_title='Isaii Intelligence', page_icon='✦', layout='centered')
API = st.sidebar.text_input('API URL', 'http://localhost:8000')
st.title('✦ Isaii Intelligence')
st.caption('An independent AI knowledge assistant prototype using public information from isaii.in')
st.info('Unofficial demonstration. Not affiliated with or endorsed by Isaii Technologies. Answers are limited to the public knowledge base.')
with st.sidebar:
    st.subheader('Knowledge base')
    if st.button('Index / Refresh company knowledge', use_container_width=True):
        try:
            r = requests.post(f'{API}/ingest', timeout=180); r.raise_for_status()
            st.success(f"Indexed {r.json()['chunks']} chunks")
        except Exception as e: st.error(str(e))
    if st.button('Check API health', use_container_width=True):
        try: st.json(requests.get(f'{API}/health', timeout=10).json())
        except Exception as e: st.error(str(e))
    st.markdown('**Example questions**')
    for q in ['What services does Isaii offer?', 'What is Gram Operations?', 'Explain Isaii Leads.', 'What does the HRMS manage?', 'What is the AI Voice Agent?']:
        if st.button(q, use_container_width=True): st.session_state.pending_question = q
if 'messages' not in st.session_state: st.session_state.messages = []
for msg in st.session_state.messages:
    with st.chat_message(msg['role']):
        st.markdown(msg['content'])
        if msg.get('sources'):
            with st.expander('Sources'):
                for s in msg['sources']: st.markdown(f"- [{s['name']}]({s['url']})")
prompt = st.chat_input('Ask about Isaii products, services or solutions...')
if st.session_state.get('pending_question'):
    prompt = st.session_state.pop('pending_question')
if prompt:
    st.session_state.messages.append({'role':'user','content':prompt})
    with st.chat_message('user'): st.markdown(prompt)
    with st.chat_message('assistant'):
        with st.spinner('Searching company knowledge...'):
            try:
                r = requests.post(f'{API}/chat', json={'question':prompt}, timeout=120); r.raise_for_status()
                data = r.json(); st.markdown(data['answer'])
                if data.get('sources'):
                    with st.expander('Sources'):
                        for s in data['sources']: st.markdown(f"- [{s['name']}]({s['url']})")
                st.session_state.messages.append({'role':'assistant','content':data['answer'],'sources':data.get('sources',[])})
            except Exception as e:
                st.error(f'Could not get an answer: {e}')
                st.session_state.messages.append({'role':'assistant','content':f'Error: {e}'})
