import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { getExampleNumber, parsePhoneNumber } from "libphonenumber-js";
import examples from "libphonenumber-js/examples.mobile.json";
import { getLocales } from "expo-localization";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Image,
    Modal,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import Toast from "react-native-toast-message";
import { signupStyles as styles } from "./styles/CompanyProfileForm.styles";
import { supabase, uploadLogo, verifyPhone } from "../lib/supabase";

const emailDomainRegex = /@(gmail|hotmail|yahoo)\./i;
import AuthLayout, { AuthField, authStyles, UploadPlaceholder } from "./AuthLayout";
import { colors } from "../lib/theme";

// Comprehensive list of countries with their codes and flags
const COUNTRIES = [
  // Popular/Most Used Countries (Top of list)
  { code: "PK", callingCode: "92", flag: "🇵🇰", name: "Pakistan" },
  { code: "US", callingCode: "1", flag: "🇺🇸", name: "United States" },
  { code: "GB", callingCode: "44", flag: "🇬🇧", name: "United Kingdom" },
  { code: "IN", callingCode: "91", flag: "🇮🇳", name: "India" },
  { code: "CA", callingCode: "1", flag: "🇨🇦", name: "Canada" },
  { code: "AU", callingCode: "61", flag: "🇦🇺", name: "Australia" },
  { code: "DE", callingCode: "49", flag: "🇩🇪", name: "Germany" },
  { code: "FR", callingCode: "33", flag: "🇫🇷", name: "France" },
  { code: "SA", callingCode: "966", flag: "🇸🇦", name: "Saudi Arabia" },
  { code: "AE", callingCode: "971", flag: "🇦🇪", name: "UAE" },

  // All Countries (Alphabetical)
  { code: "AF", callingCode: "93", flag: "🇦🇫", name: "Afghanistan" },
  { code: "AL", callingCode: "355", flag: "🇦🇱", name: "Albania" },
  { code: "DZ", callingCode: "213", flag: "🇩🇿", name: "Algeria" },
  { code: "AD", callingCode: "376", flag: "🇦🇩", name: "Andorra" },
  { code: "AO", callingCode: "244", flag: "🇦🇴", name: "Angola" },
  { code: "AR", callingCode: "54", flag: "🇦🇷", name: "Argentina" },
  { code: "AM", callingCode: "374", flag: "🇦🇲", name: "Armenia" },
  { code: "AT", callingCode: "43", flag: "🇦🇹", name: "Austria" },
  { code: "AZ", callingCode: "994", flag: "🇦🇿", name: "Azerbaijan" },
  { code: "BH", callingCode: "973", flag: "🇧🇭", name: "Bahrain" },
  { code: "BD", callingCode: "880", flag: "🇧🇩", name: "Bangladesh" },
  { code: "BY", callingCode: "375", flag: "🇧🇾", name: "Belarus" },
  { code: "BE", callingCode: "32", flag: "🇧🇪", name: "Belgium" },
  { code: "BZ", callingCode: "501", flag: "🇧🇿", name: "Belize" },
  { code: "BJ", callingCode: "229", flag: "🇧🇯", name: "Benin" },
  { code: "BT", callingCode: "975", flag: "🇧🇹", name: "Bhutan" },
  { code: "BO", callingCode: "591", flag: "🇧🇴", name: "Bolivia" },
  {
    code: "BA",
    callingCode: "387",
    flag: "🇧🇦",
    name: "Bosnia and Herzegovina",
  },
  { code: "BW", callingCode: "267", flag: "🇧🇼", name: "Botswana" },
  { code: "BR", callingCode: "55", flag: "🇧🇷", name: "Brazil" },
  { code: "BN", callingCode: "673", flag: "🇧🇳", name: "Brunei" },
  { code: "BG", callingCode: "359", flag: "🇧🇬", name: "Bulgaria" },
  { code: "BF", callingCode: "226", flag: "🇧🇫", name: "Burkina Faso" },
  { code: "BI", callingCode: "257", flag: "🇧🇮", name: "Burundi" },
  { code: "KH", callingCode: "855", flag: "🇰🇭", name: "Cambodia" },
  { code: "CM", callingCode: "237", flag: "🇨🇲", name: "Cameroon" },
  { code: "CV", callingCode: "238", flag: "🇨🇻", name: "Cape Verde" },
  {
    code: "CF",
    callingCode: "236",
    flag: "🇨🇫",
    name: "Central African Republic",
  },
  { code: "TD", callingCode: "235", flag: "🇹🇩", name: "Chad" },
  { code: "CL", callingCode: "56", flag: "🇨🇱", name: "Chile" },
  { code: "CN", callingCode: "86", flag: "🇨🇳", name: "China" },
  { code: "CO", callingCode: "57", flag: "🇨🇴", name: "Colombia" },
  { code: "KM", callingCode: "269", flag: "🇰🇲", name: "Comoros" },
  { code: "CG", callingCode: "242", flag: "🇨🇬", name: "Congo" },
  { code: "CD", callingCode: "243", flag: "🇨🇩", name: "Congo (DRC)" },
  { code: "CR", callingCode: "506", flag: "🇨🇷", name: "Costa Rica" },
  { code: "CI", callingCode: "225", flag: "🇨🇮", name: "Cote d'Ivoire" },
  { code: "HR", callingCode: "385", flag: "🇭🇷", name: "Croatia" },
  { code: "CU", callingCode: "53", flag: "🇨🇺", name: "Cuba" },
  { code: "CY", callingCode: "357", flag: "🇨🇾", name: "Cyprus" },
  { code: "CZ", callingCode: "420", flag: "🇨🇿", name: "Czech Republic" },
  { code: "DK", callingCode: "45", flag: "🇩🇰", name: "Denmark" },
  { code: "DJ", callingCode: "253", flag: "🇩🇯", name: "Djibouti" },
  { code: "DM", callingCode: "1767", flag: "🇩🇲", name: "Dominica" },
  { code: "DO", callingCode: "1", flag: "🇩🇴", name: "Dominican Republic" },
  { code: "EC", callingCode: "593", flag: "🇪🇨", name: "Ecuador" },
  { code: "EG", callingCode: "20", flag: "🇪🇬", name: "Egypt" },
  { code: "SV", callingCode: "503", flag: "🇸🇻", name: "El Salvador" },
  { code: "GQ", callingCode: "240", flag: "🇬🇶", name: "Equatorial Guinea" },
  { code: "ER", callingCode: "291", flag: "🇪🇷", name: "Eritrea" },
  { code: "EE", callingCode: "372", flag: "🇪🇪", name: "Estonia" },
  { code: "ET", callingCode: "251", flag: "🇪🇹", name: "Ethiopia" },
  { code: "FJ", callingCode: "679", flag: "🇫🇯", name: "Fiji" },
  { code: "FI", callingCode: "358", flag: "🇫🇮", name: "Finland" },
  { code: "GA", callingCode: "241", flag: "🇬🇦", name: "Gabon" },
  { code: "GM", callingCode: "220", flag: "🇬🇲", name: "Gambia" },
  { code: "GE", callingCode: "995", flag: "🇬🇪", name: "Georgia" },
  { code: "GH", callingCode: "233", flag: "🇬🇭", name: "Ghana" },
  { code: "GR", callingCode: "30", flag: "🇬🇷", name: "Greece" },
  { code: "GD", callingCode: "1473", flag: "🇬🇩", name: "Grenada" },
  { code: "GT", callingCode: "502", flag: "🇬🇹", name: "Guatemala" },
  { code: "GN", callingCode: "224", flag: "🇬🇳", name: "Guinea" },
  { code: "GW", callingCode: "245", flag: "🇬🇼", name: "Guinea-Bissau" },
  { code: "GY", callingCode: "592", flag: "🇬🇾", name: "Guyana" },
  { code: "HT", callingCode: "509", flag: "🇭🇹", name: "Haiti" },
  { code: "HN", callingCode: "504", flag: "🇭🇳", name: "Honduras" },
  { code: "HK", callingCode: "852", flag: "🇭🇰", name: "Hong Kong" },
  { code: "HU", callingCode: "36", flag: "🇭🇺", name: "Hungary" },
  { code: "IS", callingCode: "354", flag: "🇮🇸", name: "Iceland" },
  { code: "ID", callingCode: "62", flag: "🇮🇩", name: "Indonesia" },
  { code: "IR", callingCode: "98", flag: "🇮🇷", name: "Iran" },
  { code: "IQ", callingCode: "964", flag: "🇮🇶", name: "Iraq" },
  { code: "IE", callingCode: "353", flag: "🇮🇪", name: "Ireland" },
  { code: "IL", callingCode: "972", flag: "🇮🇱", name: "Israel" },
  { code: "IT", callingCode: "39", flag: "🇮🇹", name: "Italy" },
  { code: "JM", callingCode: "1876", flag: "🇯🇲", name: "Jamaica" },
  { code: "JP", callingCode: "81", flag: "🇯🇵", name: "Japan" },
  { code: "JO", callingCode: "962", flag: "🇯🇴", name: "Jordan" },
  { code: "KZ", callingCode: "7", flag: "🇰🇿", name: "Kazakhstan" },
  { code: "KE", callingCode: "254", flag: "🇰🇪", name: "Kenya" },
  { code: "KI", callingCode: "686", flag: "🇰🇮", name: "Kiribati" },
  { code: "KP", callingCode: "850", flag: "🇰🇵", name: "North Korea" },
  { code: "KR", callingCode: "82", flag: "🇰🇷", name: "South Korea" },
  { code: "KW", callingCode: "965", flag: "🇰🇼", name: "Kuwait" },
  { code: "KG", callingCode: "996", flag: "🇰🇬", name: "Kyrgyzstan" },
  { code: "LA", callingCode: "856", flag: "🇱🇦", name: "Laos" },
  { code: "LV", callingCode: "371", flag: "🇱🇻", name: "Latvia" },
  { code: "LB", callingCode: "961", flag: "🇱🇧", name: "Lebanon" },
  { code: "LS", callingCode: "266", flag: "🇱🇸", name: "Lesotho" },
  { code: "LR", callingCode: "231", flag: "🇱🇷", name: "Liberia" },
  { code: "LY", callingCode: "218", flag: "🇱🇾", name: "Libya" },
  { code: "LI", callingCode: "423", flag: "🇱🇮", name: "Liechtenstein" },
  { code: "LT", callingCode: "370", flag: "🇱🇹", name: "Lithuania" },
  { code: "LU", callingCode: "352", flag: "🇱🇺", name: "Luxembourg" },
  { code: "MO", callingCode: "853", flag: "🇲🇴", name: "Macau" },
  { code: "MK", callingCode: "389", flag: "🇲🇰", name: "North Macedonia" },
  { code: "MG", callingCode: "261", flag: "🇲🇬", name: "Madagascar" },
  { code: "MW", callingCode: "265", flag: "🇲🇼", name: "Malawi" },
  { code: "MY", callingCode: "60", flag: "🇲🇾", name: "Malaysia" },
  { code: "MV", callingCode: "960", flag: "🇲🇻", name: "Maldives" },
  { code: "ML", callingCode: "223", flag: "🇲🇱", name: "Mali" },
  { code: "MT", callingCode: "356", flag: "🇲🇹", name: "Malta" },
  { code: "MH", callingCode: "692", flag: "🇲🇭", name: "Marshall Islands" },
  { code: "MR", callingCode: "222", flag: "🇲🇷", name: "Mauritania" },
  { code: "MU", callingCode: "230", flag: "🇲🇺", name: "Mauritius" },
  { code: "MX", callingCode: "52", flag: "🇲🇽", name: "Mexico" },
  { code: "FM", callingCode: "691", flag: "🇫🇲", name: "Micronesia" },
  { code: "MD", callingCode: "373", flag: "🇲🇩", name: "Moldova" },
  { code: "MC", callingCode: "377", flag: "🇲🇨", name: "Monaco" },
  { code: "MN", callingCode: "976", flag: "🇲🇳", name: "Mongolia" },
  { code: "ME", callingCode: "382", flag: "🇲🇪", name: "Montenegro" },
  { code: "MA", callingCode: "212", flag: "🇲🇦", name: "Morocco" },
  { code: "MZ", callingCode: "258", flag: "🇲🇿", name: "Mozambique" },
  { code: "MM", callingCode: "95", flag: "🇲🇲", name: "Myanmar" },
  { code: "NA", callingCode: "264", flag: "🇳🇦", name: "Namibia" },
  { code: "NR", callingCode: "674", flag: "🇳🇷", name: "Nauru" },
  { code: "NP", callingCode: "977", flag: "🇳🇵", name: "Nepal" },
  { code: "NL", callingCode: "31", flag: "🇳🇱", name: "Netherlands" },
  { code: "NZ", callingCode: "64", flag: "🇳🇿", name: "New Zealand" },
  { code: "NI", callingCode: "505", flag: "🇳🇮", name: "Nicaragua" },
  { code: "NE", callingCode: "227", flag: "🇳🇪", name: "Niger" },
  { code: "NG", callingCode: "234", flag: "🇳🇬", name: "Nigeria" },
  { code: "NO", callingCode: "47", flag: "🇳🇴", name: "Norway" },
  { code: "OM", callingCode: "968", flag: "🇴🇲", name: "Oman" },
  { code: "PW", callingCode: "680", flag: "🇵🇼", name: "Palau" },
  { code: "PS", callingCode: "970", flag: "🇵🇸", name: "Palestine" },
  { code: "PA", callingCode: "507", flag: "🇵🇦", name: "Panama" },
  { code: "PG", callingCode: "675", flag: "🇵🇬", name: "Papua New Guinea" },
  { code: "PY", callingCode: "595", flag: "🇵🇾", name: "Paraguay" },
  { code: "PE", callingCode: "51", flag: "🇵🇪", name: "Peru" },
  { code: "PH", callingCode: "63", flag: "🇵🇭", name: "Philippines" },
  { code: "PL", callingCode: "48", flag: "🇵🇱", name: "Poland" },
  { code: "PT", callingCode: "351", flag: "🇵🇹", name: "Portugal" },
  { code: "QA", callingCode: "974", flag: "🇶🇦", name: "Qatar" },
  { code: "RO", callingCode: "40", flag: "🇷🇴", name: "Romania" },
  { code: "RU", callingCode: "7", flag: "🇷🇺", name: "Russia" },
  { code: "RW", callingCode: "250", flag: "🇷🇼", name: "Rwanda" },
  {
    code: "KN",
    callingCode: "1869",
    flag: "🇰🇳",
    name: "Saint Kitts and Nevis",
  },
  { code: "LC", callingCode: "1758", flag: "🇱🇨", name: "Saint Lucia" },
  {
    code: "VC",
    callingCode: "1784",
    flag: "🇻🇨",
    name: "Saint Vincent and the Grenadines",
  },
  { code: "WS", callingCode: "685", flag: "🇼🇸", name: "Samoa" },
  { code: "SM", callingCode: "378", flag: "🇸🇲", name: "San Marino" },
  { code: "ST", callingCode: "239", flag: "🇸🇹", name: "Sao Tome and Principe" },
  { code: "SN", callingCode: "221", flag: "🇸🇳", name: "Senegal" },
  { code: "RS", callingCode: "381", flag: "🇷🇸", name: "Serbia" },
  { code: "SC", callingCode: "248", flag: "🇸🇨", name: "Seychelles" },
  { code: "SL", callingCode: "232", flag: "🇸🇱", name: "Sierra Leone" },
  { code: "SG", callingCode: "65", flag: "🇸🇬", name: "Singapore" },
  { code: "SK", callingCode: "421", flag: "🇸🇰", name: "Slovakia" },
  { code: "SI", callingCode: "386", flag: "🇸🇮", name: "Slovenia" },
  { code: "SB", callingCode: "677", flag: "🇸🇧", name: "Solomon Islands" },
  { code: "SO", callingCode: "252", flag: "🇸🇴", name: "Somalia" },
  { code: "ZA", callingCode: "27", flag: "🇿🇦", name: "South Africa" },
  { code: "SS", callingCode: "211", flag: "🇸🇸", name: "South Sudan" },
  { code: "ES", callingCode: "34", flag: "🇪🇸", name: "Spain" },
  { code: "LK", callingCode: "94", flag: "🇱🇰", name: "Sri Lanka" },
  { code: "SD", callingCode: "249", flag: "🇸🇩", name: "Sudan" },
  { code: "SR", callingCode: "597", flag: "🇸🇷", name: "Suriname" },
  { code: "SZ", callingCode: "268", flag: "🇸🇿", name: "Eswatini" },
  { code: "SE", callingCode: "46", flag: "🇸🇪", name: "Sweden" },
  { code: "CH", callingCode: "41", flag: "🇨🇭", name: "Switzerland" },
  { code: "SY", callingCode: "963", flag: "🇸🇾", name: "Syria" },
  { code: "TW", callingCode: "886", flag: "🇹🇼", name: "Taiwan" },
  { code: "TJ", callingCode: "992", flag: "🇹🇯", name: "Tajikistan" },
  { code: "TZ", callingCode: "255", flag: "🇹🇿", name: "Tanzania" },
  { code: "TH", callingCode: "66", flag: "🇹🇭", name: "Thailand" },
  { code: "TL", callingCode: "670", flag: "🇹🇱", name: "Timor-Leste" },
  { code: "TG", callingCode: "228", flag: "🇹🇬", name: "Togo" },
  { code: "TO", callingCode: "676", flag: "🇹🇴", name: "Tonga" },
  { code: "TT", callingCode: "1868", flag: "🇹🇹", name: "Trinidad and Tobago" },
  { code: "TN", callingCode: "216", flag: "🇹🇳", name: "Tunisia" },
  { code: "TR", callingCode: "90", flag: "🇹🇷", name: "Turkey" },
  { code: "TM", callingCode: "993", flag: "🇹🇲", name: "Turkmenistan" },
  { code: "TV", callingCode: "688", flag: "🇹🇻", name: "Tuvalu" },
  { code: "UG", callingCode: "256", flag: "🇺🇬", name: "Uganda" },
  { code: "UA", callingCode: "380", flag: "🇺🇦", name: "Ukraine" },
  { code: "UY", callingCode: "598", flag: "🇺🇾", name: "Uruguay" },
  { code: "UZ", callingCode: "998", flag: "🇺🇿", name: "Uzbekistan" },
  { code: "VU", callingCode: "678", flag: "🇻🇺", name: "Vanuatu" },
  { code: "VA", callingCode: "39", flag: "🇻🇦", name: "Vatican City" },
  { code: "VE", callingCode: "58", flag: "🇻🇪", name: "Venezuela" },
  { code: "VN", callingCode: "84", flag: "🇻🇳", name: "Vietnam" },
  { code: "YE", callingCode: "967", flag: "🇾🇪", name: "Yemen" },
  { code: "ZM", callingCode: "260", flag: "🇿🇲", name: "Zambia" },
  { code: "ZW", callingCode: "263", flag: "🇿🇼", name: "Zimbabwe" },
];

const CompanyProfileContent = ({
  onSubmit,
  initialEmail,
  authUserId,
  onAlreadyFilled,
}) => {
  const [companyName, setCompanyName] = useState("");
  const [logo, setLogo] = useState(null);
  const [description, setDescription] = useState("");
  const [companyEmail, setCompanyEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const userEmail = initialEmail || ""; // the sign-in email; not editable here
  const [phone, setPhone] = useState("");
  const [profilePic, setProfilePic] = useState(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [alreadyFilled, setAlreadyFilled] = useState(false);

  // Phone verification states
  const [selectedCountry, setSelectedCountry] = useState(
    () => COUNTRIES.find((c) => c.code === getLocales()[0]?.regionCode) ||
      COUNTRIES.find((c) => c.code === "US")
  ); // Device region, fallback US
  const [showCountryPicker, setShowCountryPicker] = useState(false);
  const [formattedPhone, setFormattedPhone] = useState("");
  const [isPhoneValid, setIsPhoneValid] = useState(false);
  const [verificationStep, setVerificationStep] = useState("input"); // 'input', 'sending', 'verifying', 'verified'
  const [enteredCode, setEnteredCode] = useState("");
  const [isPhoneVerified, setIsPhoneVerified] = useState(false);

  // Country search states
  const [countrySearchQuery, setCountrySearchQuery] = useState("");
  const query = countrySearchQuery.trim().toLowerCase();
  const filteredCountries = query
    ? COUNTRIES.filter((c) => c.name.toLowerCase().includes(query) || c.code.toLowerCase().includes(query) || c.callingCode.includes(query))
    : COUNTRIES;
  let phonePlaceholder = "Enter phone number";
  try {
    phonePlaceholder = getExampleNumber(selectedCountry.code, examples)?.formatNational() || phonePlaceholder;
  } catch {}


  const router = useRouter();

  useEffect(() => {
    const checkProfile = async () => {
      if (!authUserId) return;
      setLoading(true);
      const { data: user, error } = await supabase
        .from("users")
        .select("id, company_id")
        .eq("auth_user_id", authUserId)
        .maybeSingle();
      if (user && user.company_id) {
        setAlreadyFilled(true);
        if (onAlreadyFilled) onAlreadyFilled();
      }
      setLoading(false);
    };
    checkProfile();
  }, [authUserId]);

  const handleLogoPick = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      setError("Permission to access media library is required!");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled && result.assets && result.assets.length > 0) {
      setLogo(result.assets[0]);
    }
  };

  const handleProfilePicPick = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      setError("Permission to access media library is required!");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled && result.assets && result.assets.length > 0) {
      setProfilePic(result.assets[0]);
    }
  };

  // Phone formatting and validation functions
  const formatPhoneNumber = (phoneNumber, countryCodeParam) => {
    try {
      if (!phoneNumber) {
        setIsPhoneValid(false);
        return "";
      }

      // Remove any non-digit characters
      const cleanNumber = phoneNumber.replace(/[^\d]/g, "");

      // Don't format if number is too short
      if (cleanNumber.length < 3) {
        setIsPhoneValid(false);
        return cleanNumber;
      }

      // Add country code to create full international number
      const fullNumber = `+${countryCodeParam}${cleanNumber}`;

      // Parse and format the number
      const parsed = parsePhoneNumber(fullNumber);
      if (parsed && parsed.isValid()) {
        setIsPhoneValid(true);
        // Return national format without country code for input display
        return parsed
          .formatNational()
          .replace(/^\+\d+\s*/, "")
          .trim();
      } else if (parsed) {
        // Even if not fully valid, try to format partially for better UX
        const nationalFormat = parsed
          .formatNational()
          .replace(/^\+\d+\s*/, "")
          .trim();
        setIsPhoneValid(false);
        return nationalFormat || cleanNumber;
      }

      setIsPhoneValid(false);

      // Fallback: Apply basic formatting for common patterns
      return applyBasicPhoneFormatting(cleanNumber, selectedCountry.code);
    } catch (error) {
      setIsPhoneValid(false);
      // Fallback: Apply basic formatting for common patterns
      return applyBasicPhoneFormatting(
        phoneNumber.replace(/[^\d]/g, ""),
        selectedCountry.code,
      );
    }
  };

  // Fallback formatting for when libphonenumber fails
  const applyBasicPhoneFormatting = (digits, countryCode) => {
    if (!digits) return "";

    // Apply country-specific basic formatting patterns
    switch (countryCode) {
      case "US":
      case "CA":
        // North American format: (XXX) XXX-XXXX
        if (digits.length >= 6) {
          return `(${digits.substring(0, 3)}) ${digits.substring(3, 6)}-${digits.substring(6, 10)}`;
        } else if (digits.length >= 3) {
          return `(${digits.substring(0, 3)}) ${digits.substring(3)}`;
        }
        return digits;

      case "GB":
        // UK format: XXXX XXX XXXX
        if (digits.length >= 7) {
          return `${digits.substring(0, 4)} ${digits.substring(4, 7)} ${digits.substring(7, 11)}`;
        } else if (digits.length >= 4) {
          return `${digits.substring(0, 4)} ${digits.substring(4)}`;
        }
        return digits;

      case "PK":
        // Pakistan format: XXX XXXXXXX
        if (digits.length >= 3) {
          return `${digits.substring(0, 3)} ${digits.substring(3, 10)}`;
        }
        return digits;

      case "IN":
        // India format: XXXXX XXXXX
        if (digits.length >= 5) {
          return `${digits.substring(0, 5)} ${digits.substring(5, 10)}`;
        }
        return digits;

      case "DE":
        // Germany format: XXX XXXXXXXX
        if (digits.length >= 3) {
          return `${digits.substring(0, 3)} ${digits.substring(3, 11)}`;
        }
        return digits;

      case "FR":
        // France format: XX XX XX XX XX
        if (digits.length >= 2) {
          return digits.match(/.{1,2}/g)?.join(" ") || digits;
        }
        return digits;

      case "AU":
        // Australia format: XXXX XXX XXX
        if (digits.length >= 8) {
          return `${digits.substring(0, 4)} ${digits.substring(4, 7)} ${digits.substring(7, 10)}`;
        } else if (digits.length >= 4) {
          return `${digits.substring(0, 4)} ${digits.substring(4)}`;
        }
        return digits;

      default:
        // Generic formatting: add space every 3-4 digits
        if (digits.length >= 6) {
          return `${digits.substring(0, 3)} ${digits.substring(3, 6)} ${digits.substring(6)}`;
        } else if (digits.length >= 3) {
          return `${digits.substring(0, 3)} ${digits.substring(3)}`;
        }
        return digits;
    }
  };

  // Get maximum phone number length for country
  const getMaxPhoneLength = (countryCode) => {
    const maxLengths = {
      US: 10,
      CA: 10, // North America
      GB: 11,
      IE: 10, // UK & Ireland
      DE: 11,
      FR: 10,
      IT: 10,
      ES: 9,
      NL: 9, // Western Europe
      PK: 10,
      IN: 10,
      BD: 11, // South Asia
      AU: 9,
      NZ: 9, // Oceania
      BR: 11,
      MX: 10,
      AR: 10, // Latin America
      CN: 11,
      JP: 11,
      KR: 11, // East Asia
      SA: 9,
      AE: 9,
      EG: 10, // Middle East & Africa
      RU: 10,
      UA: 9, // Eastern Europe
      ZA: 9,
      NG: 8,
      KE: 9, // Africa
    };
    return maxLengths[countryCode] || 15; // Default to 15 for unknown countries
  };

  const handlePhoneChange = (text) => {
    // Remove non-digit characters for input
    const digitsOnly = text.replace(/[^\d]/g, "");

    // Apply country-specific length limit
    const maxLength = getMaxPhoneLength(selectedCountry.code);
    const limitedDigits = digitsOnly.substring(0, maxLength);

    setPhone(limitedDigits);

    // Format for display
    const formatted = formatPhoneNumber(
      limitedDigits,
      selectedCountry.callingCode,
    );
    setFormattedPhone(formatted);

    // Reset verification if phone changes
    if (verificationStep !== "input") {
      setVerificationStep("input");
      setIsPhoneVerified(false);
      setEnteredCode("");
    }
  };

  const handleSendVerification = async () => {
    if (!isPhoneValid) {
      Toast.show({
        type: "error",
        text1: "Invalid Phone Number",
        text2: "Please enter a valid phone number",
      });
      return;
    }

    setVerificationStep("sending");
    try {
      await verifyPhone("send", `+${selectedCountry.callingCode}${phone}`);
      Toast.show({
        type: "success",
        text1: "Verification Code Sent",
        text2: `SMS sent to ${formattedPhone}`,
        visibilityTime: 6000,
      });
      setVerificationStep("verifying");
    } catch (error) {
      Toast.show({
        type: "error",
        text1: "Verification Failed",
        text2: error.message || "Please try again",
        visibilityTime: 4000,
      });
      setVerificationStep("input");
    }
  };

  const handleVerifyCode = async () => {
    if (enteredCode.length !== 6) {
      Toast.show({
        type: "error",
        text1: "Invalid Code",
        text2: "Please enter a 6-digit verification code",
      });
      return;
    }

    try {
      // The server checks the code with Twilio and records the number as verified.
      await verifyPhone("check", `+${selectedCountry.callingCode}${phone}`, enteredCode);
      setIsPhoneVerified(true);
      setVerificationStep("verified");
      setEnteredCode("");
      Toast.show({
        type: "success",
        text1: "Phone Verified",
        text2: "Your phone number has been successfully verified",
      });
    } catch (error) {
      Toast.show({
        type: "error",
        text1: "Verification Failed",
        text2: error.message || "Please try again",
      });
    }
  };

  const onSelectCountry = (country) => {
    setSelectedCountry(country);
    setShowCountryPicker(false);
    setCountrySearchQuery(""); // Clear search when selecting a country
    // Reformat phone number with new country code
    if (phone) {
      const formatted = formatPhoneNumber(phone, country.callingCode);
      setFormattedPhone(formatted);
    }
  };



  // Handle country search input
  const handleCountrySearch = (text) => {
    setCountrySearchQuery(text);
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);

    if (
      !companyName ||
      !description ||
      !companyEmail ||
      !fullName ||
      !userEmail ||
      !phone
    ) {
      setError("All fields are required.");
      setSubmitting(false);
      return;
    }

    if (emailDomainRegex.test(companyEmail)) {
      setError("Please use a business email (not gmail, hotmail, yahoo).");
      setSubmitting(false);
      return;
    }

    // Encourage phone verification but don't require it
    if (phone && !isPhoneVerified) {
      Toast.show({
        type: "info",
        text1: "Phone Not Verified",
        text2: "Consider verifying your phone number for better security",
        visibilityTime: 4000,
      });
    }

    setError("");

    // The logo is uploaded to the logos bucket once the company exists (step 5); the picture stays local for now.
    const profilePicUrl = profilePic?.uri || null;

    // 1-2. Is the name or email already used? (Other companies aren't readable, so ask the database.)
    const { data: taken, error: takenError } = await supabase.rpc("company_taken", { p_name: companyName, p_email: companyEmail });

    if (takenError) {
      setError("Error checking company: " + takenError.message);
      setSubmitting(false);
      return;
    }

    if (taken?.name) {
      setError("Company already exists.");
      setSubmitting(false);
      return;
    }

    if (taken?.email) {
      setError("A company with this email already exists.");
      setSubmitting(false);
      return;
    }

    // 3. Create new company
    const { data: newCompany, error: companyError } = await supabase
      .from("companies")
      .insert([
        {
          name: companyName,
          email: companyEmail,
          description,
          admin_user_id: authUserId,
        },
      ])
      .select()
      .single();

    if (companyError) {
      setError("Error creating company: " + companyError.message);
      setSubmitting(false);
      return;
    }
    if (!newCompany) {
      setError("Could not create company.");
      setSubmitting(false);
      return;
    }

    // 4. Insert user linked to company (this user becomes the admin)
    const fullPhoneNumber = `+${selectedCountry.callingCode}${phone}`;

    const { error: userError } = await supabase.from("users").insert([
      {
        auth_user_id: authUserId,
        company_id: newCompany.id,
        full_name: fullName,
        email: userEmail,
        phone: fullPhoneNumber,
        phone_verified: isPhoneVerified,
        profile_pic_url: profilePicUrl,
        role: "Owner", // First user is always the owner
        status: "active",
      },
    ]);

    if (userError) {
      setError("Error creating user: " + userError.message);
      setSubmitting(false);
      return;
    }

    // 5. Logo: upload to the public logos bucket (needs the user row: storage checks my_company_id()) and save
    // its https URL. A failed upload doesn't block sign-up; it can be added later on the Chatbot tab.
    if (logo) {
      try {
        const logoUrl = await uploadLogo(newCompany.id, logo);
        await supabase.from("companies").update({ logo: logoUrl }).eq("id", newCompany.id);
        newCompany.logo = logoUrl;
      } catch (e) {
        Toast.show({ type: "info", text1: "Logo not uploaded", text2: `${e.message} You can add it later on the Chatbot tab.` });
      }
    }

    setSubmitting(false);
    setSubmitted(true);
    // Success
    if (onSubmit)
      onSubmit({
        company: newCompany,
        user: { fullName, email: userEmail, phone, profilePicUrl },
      });

    // Route to dashboard after successful submission
    Toast.show({
      type: "success",
      text1: "Success",
      text2: "Company profile created successfully!",
    });

    setTimeout(() => {
      router.replace("/home");
    }, 1000);
  };

  const handleSignOut = async () => {
    try {
      await supabase.auth.signOut();
      router.replace("/auth/login");
    } catch (error) {
      console.error("Error signing out:", error);
      // Still try to redirect even if there's an error
      router.replace("/auth/login");
    }
  };

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <Text>Loading...</Text>
      </View>
    );
  }

  if (alreadyFilled) {
    return null; // Or show a message like "Profile already completed."
  }

  return (
    <AuthLayout
      wide
      receipt="setup"
      step={2}
      badge="Step 2 of 3"
      title="Set up your company"
      subtitle="Tell us about your business and how customers can reach you."
      footer={
        <TouchableOpacity onPress={handleSignOut} accessibilityRole="button">
          <Text style={authStyles.signOutLink}>Sign out</Text>
        </TouchableOpacity>
      }
    >
          <Text style={authStyles.sectionTitle}>Company</Text>
          <AuthField
            label="Company name"
            value={companyName}
            onChangeText={setCompanyName}
            placeholder="Acme Inc."
          />
          <View style={{ gap: 6 }}>
            <Text style={authStyles.label}>Logo</Text>
            <View style={authStyles.uploadRow}>
              {logo ? (
                <Image source={{ uri: logo.uri }} style={authStyles.uploadPreview} />
              ) : (
                <UploadPlaceholder name={companyName} />
              )}
              <TouchableOpacity onPress={handleLogoPick} style={authStyles.secondaryButton} accessibilityRole="button">
                <Text style={authStyles.secondaryButtonText}>{logo ? "Change logo" : "Upload logo"}</Text>
              </TouchableOpacity>
            </View>
          </View>
          <AuthField
            label="Description"
            value={description}
            onChangeText={setDescription}
            placeholder="What does your company do?"
            multiline
            style={authStyles.multiline}
          />
          <AuthField
            label="Business email"
            value={companyEmail}
            onChangeText={setCompanyEmail}
            placeholder="support@acme.com"
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <Text style={authStyles.sectionTitle}>Your details</Text>
          <AuthField
            label="Full name"
            value={fullName}
            onChangeText={setFullName}
            placeholder="Jane Doe"
          />
          <View style={{ gap: 6 }}>
            <Text style={authStyles.label}>Profile picture</Text>
            <View style={authStyles.uploadRow}>
              {profilePic ? (
                <Image source={{ uri: profilePic.uri }} style={[authStyles.uploadPreview, { borderRadius: 28 }]} />
              ) : (
                <UploadPlaceholder name={fullName} round />
              )}
              <TouchableOpacity onPress={handleProfilePicPick} style={authStyles.secondaryButton} accessibilityRole="button">
                <Text style={authStyles.secondaryButtonText}>{profilePic ? "Change picture" : "Upload picture"}</Text>
              </TouchableOpacity>
            </View>
          </View>
          <View style={{ gap: 6 }}>
            <Text style={authStyles.label}>Your email</Text>
            <View style={authStyles.readOnlyBox}>
              <Text style={authStyles.readOnlyText}>{userEmail}</Text>
            </View>
          </View>

          {/* Phone Number with Country Code and Verification */}
          <Text style={authStyles.label}>Phone number</Text>

          {/* Country Selector */}
          <TouchableOpacity
            onPress={() => setShowCountryPicker(true)}
            style={styles.countrySelector}
          >
            <Text style={styles.countryFlag}>{selectedCountry.flag}</Text>
            <Text style={styles.countryCode}>
              +{selectedCountry.callingCode}
            </Text>
            <Text style={styles.countryName}>{selectedCountry.name}</Text>
            <Ionicons name="chevron-down" size={20} color={colors.textSecondary} />
          </TouchableOpacity>

          {/* Phone Input */}
          <View style={styles.phoneInputContainer}>
            <TextInput
              style={[styles.input, styles.phoneInput]}
              value={formattedPhone}
              onChangeText={handlePhoneChange}
              placeholder={phonePlaceholder}
              placeholderTextColor={styles.input.placeholderTextColor || "#aaa"}
              keyboardType="phone-pad"
              maxLength={getMaxPhoneLength(selectedCountry.code) + 5} // Add extra for formatting spaces
            />
            {verificationStep === "verified" ? (
              <View style={[styles.phoneAction, styles.phoneActionVerified]}>
                <Ionicons name="checkmark" size={15} color={colors.success} />
                <Text style={[styles.phoneActionText, { color: colors.success }]}>Verified</Text>
              </View>
            ) : verificationStep === "sending" ? (
              <View style={[styles.phoneAction, styles.phoneActionVerify]}>
                <ActivityIndicator size="small" color={colors.primary} />
              </View>
            ) : verificationStep === "input" && phone && isPhoneValid ? (
              <TouchableOpacity
                onPress={handleSendVerification}
                style={[styles.phoneAction, styles.phoneActionVerify]}
                accessibilityRole="button"
                accessibilityLabel="Verify phone number"
              >
                <Text style={styles.phoneActionText}>Verify</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Phone Verification Section */}
          {!!phone && isPhoneValid && verificationStep === "verifying" && (
            <View style={styles.verificationContainer}>
              {(
                <View style={styles.codeInputContainer}>
                  <Text style={styles.codeLabel}>
                    Enter 6-digit verification code
                  </Text>
                  <TextInput
                    style={styles.codeInput}
                    value={enteredCode}
                    onChangeText={setEnteredCode}
                    placeholder="000000"
                    placeholderTextColor="#aaa"
                    keyboardType="number-pad"
                    maxLength={6}
                  />
                  <TouchableOpacity
                    onPress={handleVerifyCode}
                    style={styles.verifyCodeButton}
                  >
                    <Text style={styles.verifyCodeButtonText}>Verify</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={handleSendVerification}
                    style={styles.resendButton}
                  >
                    <Text style={styles.resendButtonText}>Resend Code</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          {/* Country Picker Modal */}
          <Modal
            visible={showCountryPicker}
            animationType="slide"
            transparent={true}
          >
            <View style={styles.modalContainer}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Country</Text>
                  <TouchableOpacity onPress={() => setShowCountryPicker(false)}>
                    <Ionicons name="close" size={24} color={colors.text} />
                  </TouchableOpacity>
                </View>

                {/* Search Input */}
                <View style={styles.searchContainer}>
                  <Ionicons
                    name="search"
                    size={20}
                    color={colors.textSecondary}
                    style={styles.searchIcon}
                  />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search countries..."
                    value={countrySearchQuery}
                    onChangeText={handleCountrySearch}
                    placeholderTextColor="#999"
                  />
                  {countrySearchQuery.length > 0 && (
                    <TouchableOpacity
                      onPress={() => setCountrySearchQuery("")}
                      style={styles.clearButton}
                    >
                      <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
                    </TouchableOpacity>
                  )}
                </View>

                <ScrollView style={styles.countryList}>
                  {filteredCountries.map((country) => (
                    <TouchableOpacity
                      key={country.code}
                      style={styles.countryItem}
                      onPress={() => onSelectCountry(country)}
                    >
                      <Text style={styles.countryFlag}>{country.flag}</Text>
                      <Text style={styles.countryName}>{country.name}</Text>
                      <Text style={styles.countryCode}>
                        +{country.callingCode}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  {filteredCountries.length === 0 && (
                    <View style={styles.noResultsContainer}>
                      <Text style={styles.noResultsText}>
                        No countries found
                      </Text>
                    </View>
                  )}
                </ScrollView>
              </View>
            </View>
          </Modal>

          {error ? <Text style={authStyles.errorText}>{error}</Text> : null}
          {submitted && <Text style={authStyles.successText}>Your company is set up.</Text>}
          <TouchableOpacity
            onPress={handleSubmit}
            style={[authStyles.primaryButton, (submitting || submitted) && { opacity: 0.6 }]}
            disabled={submitting || submitted}
            accessibilityRole="button"
          >
            <Text style={authStyles.primaryButtonText}>
              {submitting ? "Saving..." : "Save and continue"}
            </Text>
          </TouchableOpacity>
    </AuthLayout>
  );
};

export default CompanyProfileContent;
