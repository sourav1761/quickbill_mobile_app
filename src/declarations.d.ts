// Type declarations for modules that don't ship their own .d.ts

declare module 'react-native-vector-icons/Ionicons' {
  import { Component } from 'react'
  import { TextProps } from 'react-native'

  interface IconProps extends TextProps {
    name: string
    size?: number
    color?: string
    style?: object
  }

  class Icon extends Component<IconProps> {}
  export default Icon
}

declare module 'react-native-vector-icons/Feather' {
  import { Component } from 'react'
  import { TextProps } from 'react-native'

  interface IconProps extends TextProps {
    name: string
    size?: number
    color?: string
    style?: object
  }

  class Icon extends Component<IconProps> {}
  export default Icon
}

declare module 'react-native-data-scanner' {
  interface ScannedBarcode {
    value: string
    format: string
  }

  interface DataScannerInstance {
    scanBarcode(options?: object): Promise<ScannedBarcode>
  }

  export const DataScanner: DataScannerInstance
}

// Allow process.env access
declare const process: {
  env: Record<string, string | undefined>
}
