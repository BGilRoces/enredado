# Prueba: qué deja leer Instagram de saume.ok

Status: ready-for-human

Script: `.scratch/rediseno-panel/prueba/probar.mjs` (solo lectura). Falta correrlo con un token real.

## Pasos (dueño)

1. developers.facebook.com → app del panel → permisos: sumar `instagram_business_manage_insights`, `instagram_business_manage_comments`, `instagram_business_manage_messages`.
2. Instagram → API setup with Instagram business login → "Generate token" en saume.ok (dura 60 días).
3. En la app de Instagram de saume.ok: Configuración → Mensajes y respuestas a historias → Controles de mensajes → permitir acceso a los mensajes (herramientas conectadas).
4. `node .scratch/rediseno-panel/prueba/probar.mjs` y pegar el token cuando lo pide. No pegarlo en el chat.

## Listo cuando

Existe `prueba/resultado.md` y el spec refleja lo que respondió.

## Comments

2026-12-17: script probado contra una API simulada. Cuenta publicitaria "Saume USD" (conector de Meta): los anuncios de video devuelven reproducciones al 25, 50, 75, 95 y 100% y tiempo promedio. La curva por segundo no está en el conector; queda sin verificar.
