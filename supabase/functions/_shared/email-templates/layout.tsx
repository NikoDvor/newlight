/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Container,
  Head,
  Html,
  Preview,
  Section,
  Text,
} from 'npm:@react-email/components@0.0.22'

// Shared NewLight look for every auth email: navy page, white card, electric blue button.
export const Shell = ({
  preview,
  children,
}: {
  preview: string
  children: React.ReactNode
}) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{preview}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={logo}>NewLight</Text>
        <Section style={card}>{children}</Section>
        <Text style={brandFooter}>NewLight Marketing · newlight-app.com</Text>
      </Container>
    </Body>
  </Html>
)

const fontFamily =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

const main = { backgroundColor: '#060b18', fontFamily, margin: '0', padding: '32px 12px' }
const container = { maxWidth: '520px', margin: '0 auto' }
const logo = {
  fontSize: '24px',
  fontWeight: 'bold' as const,
  letterSpacing: '-0.3px',
  color: '#ffffff',
  textAlign: 'center' as const,
  margin: '0 0 20px',
}
const card = { backgroundColor: '#ffffff', borderRadius: '14px', padding: '32px 28px' }
const brandFooter = {
  fontSize: '12px',
  color: '#8794ad',
  textAlign: 'center' as const,
  margin: '20px 0 0',
}

export const h1 = {
  fontSize: '22px',
  fontWeight: 'bold' as const,
  color: '#0b1220',
  lineHeight: '1.3',
  margin: '0 0 16px',
}
export const text = {
  fontSize: '15px',
  color: '#414b5e',
  lineHeight: '1.6',
  margin: '0 0 24px',
}
export const link = { color: '#1c7fc9', textDecoration: 'underline' }
export const button = {
  backgroundColor: '#4fb0f5',
  color: '#060b18',
  fontSize: '15px',
  fontWeight: 'bold' as const,
  borderRadius: '10px',
  padding: '13px 24px',
  textDecoration: 'none',
}
export const small = { fontSize: '12px', color: '#8a93a3', lineHeight: '1.5', margin: '26px 0 0' }
export const codeStyle = {
  fontFamily: 'Courier, monospace',
  fontSize: '28px',
  fontWeight: 'bold' as const,
  letterSpacing: '4px',
  color: '#0b1220',
  margin: '0 0 8px',
}
