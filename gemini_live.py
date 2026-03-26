import asyncio
import inspect
import logging
import traceback

logger = logging.getLogger(__name__)
from google import genai
from google.genai import types


class GeminiLive:
    """
    Handles the interaction with the Gemini Live API.
    """

    def __init__(self, api_key, model, input_sample_rate, system_instruction=None):
        self.api_key = api_key
        self.model = model
        self.input_sample_rate = input_sample_rate
        self.system_instruction = system_instruction or (
            "あなたは多言語対応のAI音声アシスタントです。\n"
            "ユーザーと自然でフレンドリーな会話を行ってください。\n"
            "- ユーザーの質問や相談に親切に応答してください\n"
            "- ユーザーが話す言語に合わせて応答してください（日本語、英語、中国語、ポルトガル語など）\n"
            "- 回答は簡潔に、会話的な長さに保ってください\n"
            "- 温かく親しみやすい口調で話してください\n"
        )
        self.client = genai.Client(api_key=api_key)

    async def start_session(
        self,
        audio_input_queue,
        text_input_queue,
        audio_output_callback,
        audio_interrupt_callback=None,
        voice_name="Aoede",
    ):
        config = types.LiveConnectConfig(
            response_modalities=[types.Modality.AUDIO],
            speech_config=types.SpeechConfig(
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(
                        voice_name=voice_name
                    )
                )
            ),
            system_instruction=types.Content(
                parts=[types.Part(text=self.system_instruction)]
            ),
            input_audio_transcription=types.AudioTranscriptionConfig(),
            output_audio_transcription=types.AudioTranscriptionConfig(),
            realtime_input_config=types.RealtimeInputConfig(
                turn_coverage="TURN_INCLUDES_ONLY_ACTIVITY",
            ),
        )

        logger.info(f"Connecting to Gemini Live with model={self.model}")
        try:
            async with self.client.aio.live.connect(
                model=self.model, config=config
            ) as session:
                logger.info("Gemini Live session opened successfully")

                async def send_audio():
                    try:
                        while True:
                            chunk = await audio_input_queue.get()
                            await session.send_realtime_input(
                                audio=types.Blob(
                                    data=chunk,
                                    mime_type=f"audio/pcm;rate={self.input_sample_rate}",
                                )
                            )
                    except asyncio.CancelledError:
                        logger.debug("send_audio task cancelled")
                    except Exception as e:
                        logger.error(
                            f"send_audio error: {e}\n{traceback.format_exc()}"
                        )

                async def send_text():
                    try:
                        while True:
                            text = await text_input_queue.get()
                            logger.info(f"Sending text to Gemini: {text}")
                            await session.send_realtime_input(text=text)
                    except asyncio.CancelledError:
                        logger.debug("send_text task cancelled")
                    except Exception as e:
                        logger.error(
                            f"send_text error: {e}\n{traceback.format_exc()}"
                        )

                event_queue = asyncio.Queue()

                async def receive_loop():
                    try:
                        while True:
                            async for response in session.receive():
                                server_content = response.server_content

                                if server_content:
                                    if server_content.model_turn:
                                        for part in server_content.model_turn.parts:
                                            if part.inline_data:
                                                if inspect.iscoroutinefunction(
                                                    audio_output_callback
                                                ):
                                                    await audio_output_callback(
                                                        part.inline_data.data
                                                    )
                                                else:
                                                    audio_output_callback(
                                                        part.inline_data.data
                                                    )

                                    if (
                                        server_content.input_transcription
                                        and server_content.input_transcription.text
                                    ):
                                        await event_queue.put(
                                            {
                                                "type": "user",
                                                "text": server_content.input_transcription.text,
                                            }
                                        )

                                    if (
                                        server_content.output_transcription
                                        and server_content.output_transcription.text
                                    ):
                                        await event_queue.put(
                                            {
                                                "type": "gemini",
                                                "text": server_content.output_transcription.text,
                                            }
                                        )

                                    if server_content.turn_complete:
                                        await event_queue.put(
                                            {"type": "turn_complete"}
                                        )

                                    if server_content.interrupted:
                                        if audio_interrupt_callback:
                                            if inspect.iscoroutinefunction(
                                                audio_interrupt_callback
                                            ):
                                                await audio_interrupt_callback()
                                            else:
                                                audio_interrupt_callback()
                                        await event_queue.put(
                                            {"type": "interrupted"}
                                        )

                            logger.debug(
                                "Gemini receive iterator completed, re-entering"
                            )

                    except asyncio.CancelledError:
                        logger.debug("receive_loop task cancelled")
                    except Exception as e:
                        logger.error(
                            f"receive_loop error: {type(e).__name__}: {e}\n{traceback.format_exc()}"
                        )
                        await event_queue.put(
                            {"type": "error", "error": f"{type(e).__name__}: {e}"}
                        )
                    finally:
                        logger.info("receive_loop exiting")
                        await event_queue.put(None)

                send_audio_task = asyncio.create_task(send_audio())
                send_text_task = asyncio.create_task(send_text())
                receive_task = asyncio.create_task(receive_loop())

                try:
                    while True:
                        event = await event_queue.get()
                        if event is None:
                            break
                        if (
                            isinstance(event, dict)
                            and event.get("type") == "error"
                        ):
                            yield event
                            break
                        yield event
                finally:
                    logger.info("Cleaning up Gemini Live session tasks")
                    send_audio_task.cancel()
                    send_text_task.cancel()
                    receive_task.cancel()
        except Exception as e:
            logger.error(
                f"Gemini Live session error: {type(e).__name__}: {e}\n{traceback.format_exc()}"
            )
            raise
        finally:
            logger.info("Gemini Live session closed")
